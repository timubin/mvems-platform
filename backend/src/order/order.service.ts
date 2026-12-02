import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis.service';
import { EventsGateway } from '../realtime/events.gateway';
import { TicketService } from '../ticket/ticket.service';
import { PaymentService } from '../payment/payment.service';
import { EmailService } from '../email/email.service';
import {
  EventStatus,
  OrderStatus,
  Prisma,
  Role,
  SeatStatus,
} from '@prisma/client';
import { CreateOrderDto } from './dto/order.dto';

@Injectable()
export class OrderService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrderService.name);
  private expiryTimer: NodeJS.Timeout | null = null;

  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private eventsGateway: EventsGateway,
    private ticketService: TicketService,
    private paymentService: PaymentService,
    private emailService: EmailService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID) {
      return;
    }
    this.expiryTimer = setInterval(() => {
      this.expirePendingOrders().catch((err) => {
        this.logger.error('Failed to run order expiry job', err);
      });
    }, 30_000);
  }

  onModuleDestroy() {
    if (this.expiryTimer) {
      clearInterval(this.expiryTimer);
      this.expiryTimer = null;
    }
  }

  async expirePendingOrders() {
    const now = new Date();
    const expired = await this.prisma.order.findMany({
      where: {
        status: OrderStatus.PENDING,
        expiresAt: { lt: now },
      },
      select: {
        id: true,
        eventId: true,
        attendeeId: true,
        seats: { select: { id: true } },
      },
    });

    if (expired.length === 0) return 0;

    const expiredIds = expired.map((o) => o.id);

    await this.prisma.$transaction(async (tx) => {
      await tx.order.updateMany({
        where: { id: { in: expiredIds } },
        data: { status: OrderStatus.EXPIRED },
      });

      await tx.seat.updateMany({
        where: { orderId: { in: expiredIds } },
        data: { status: SeatStatus.AVAILABLE, orderId: null, bookedById: null },
      });
    });

    for (const o of expired) {
      this.eventsGateway.emitOrderStatus(o.attendeeId, o.id, 'EXPIRED');
      for (const s of o.seats) {
        await this.redis.del(`seat:${o.eventId}:${s.id}`);
        this.eventsGateway.emitSeatReleased(o.eventId, s.id);
      }
    }

    this.logger.log(
      `Auto-expired ${expiredIds.length} unpaid pending order(s)`,
    );
    return expiredIds.length;
  }

  async createOrder(attendeeId: string, dto: CreateOrderDto) {
    const event = await this.prisma.event.findUnique({
      where: { id: dto.eventId },
    });
    if (!event) throw new NotFoundException('Event not found');

    if (
      event.status !== EventStatus.PUBLISHED &&
      event.status !== EventStatus.LIVE
    ) {
      throw new BadRequestException('Tickets are not available for this event');
    }

    const now = new Date();
    let subtotal = 0;
    let currency = 'USD';
    const orderItemsData: {
      tierId: string;
      quantity: number;
      unitPrice: number;
    }[] = [];

    for (const item of dto.items) {
      const tier = await this.prisma.ticketTier.findUnique({
        where: { id: item.tierId },
      });
      if (!tier || tier.eventId !== dto.eventId) {
        throw new BadRequestException(`Invalid ticket tier: ${item.tierId}`);
      }

      if (now < tier.saleStart || now > tier.saleEnd) {
        throw new BadRequestException(
          `Ticket tier "${tier.name}" is outside its sale window`,
        );
      }

      if (
        item.quantity < tier.minPerOrder ||
        item.quantity > tier.maxPerOrder
      ) {
        throw new BadRequestException(
          `Quantity for "${tier.name}" must be between ${tier.minPerOrder} and ${tier.maxPerOrder}`,
        );
      }

      if (tier.capacity - tier.soldCount < item.quantity) {
        throw new BadRequestException(
          `Not enough tickets available for ${tier.name}`,
        );
      }

      currency = tier.currency || currency;
      let price = Number(tier.price);
      if (
        tier.earlyBirdPrice !== null &&
        tier.earlyBirdUntil &&
        now < tier.earlyBirdUntil
      ) {
        price = Number(tier.earlyBirdPrice);
      }

      subtotal += price * item.quantity;
      orderItemsData.push({
        tierId: tier.id,
        quantity: item.quantity,
        unitPrice: price,
      });
    }

    subtotal = Number(subtotal.toFixed(2));
    let discountAmount = 0;
    let couponId: string | null = null;

    if (dto.couponCode?.trim()) {
      const validated = await this.ticketService.validateCoupon(
        dto.couponCode,
        dto.eventId,
        subtotal,
        attendeeId,
      );
      couponId = validated.couponId;
      discountAmount = validated.discountAmount;
    }

    const discountedSubtotal = Math.max(0, subtotal - discountAmount);
    const serviceFee =
      discountedSubtotal === 0 ? 0 : Number((subtotal * 0.05).toFixed(2));
    const taxAmount =
      discountedSubtotal === 0
        ? 0
        : Number((discountedSubtotal * 0.15).toFixed(2));
    const totalAmount = Number(
      (discountedSubtotal + serviceFee + taxAmount).toFixed(2),
    );

    const expiresAt = new Date(Date.now() + 10 * 60_000);
    const requestedSeatIds = dto.seatIds
      ? Array.from(new Set(dto.seatIds))
      : [];

    if (requestedSeatIds.length > 0) {
      const totalRequestedQty = orderItemsData.reduce(
        (sum, i) => sum + i.quantity,
        0,
      );
      if (requestedSeatIds.length !== totalRequestedQty) {
        throw new BadRequestException(
          `Selected seats (${requestedSeatIds.length}) must match total ticket quantity (${totalRequestedQty})`,
        );
      }

      const seats = await this.prisma.seat.findMany({
        where: { id: { in: requestedSeatIds }, eventId: dto.eventId },
      });
      if (seats.length !== requestedSeatIds.length) {
        throw new BadRequestException('One or more selected seats are invalid');
      }

      for (const s of seats) {
        if (s.status !== SeatStatus.AVAILABLE) {
          throw new BadRequestException(`Seat ${s.number} is not available`);
        }
        const holder = await this.redis.get<string>(
          `seat:${dto.eventId}:${s.id}`,
        );
        if (holder && holder !== attendeeId) {
          throw new BadRequestException(
            `Seat ${s.number} is currently locked by another attendee`,
          );
        }
      }
    }

    // Zero-amount (FREE) orders are fulfilled immediately
    if (totalAmount === 0) {
      const freeOrder = await this.prisma.$transaction(async (tx) => {
        for (const item of orderItemsData) {
          const updated = await tx.ticketTier.updateMany({
            where: {
              id: item.tierId,
              capacity: { gte: item.quantity },
            },
            data: { soldCount: { increment: item.quantity } },
          });
          if (updated.count === 0) {
            throw new BadRequestException('Tickets sold out');
          }
        }

        if (couponId) {
          await tx.coupon.update({
            where: { id: couponId },
            data: { usesCount: { increment: 1 } },
          });
        }

        const created = await tx.order.create({
          data: {
            attendeeId,
            eventId: dto.eventId,
            couponId,
            status: OrderStatus.COMPLETED,
            subtotal,
            discountAmount,
            serviceFee: 0,
            taxAmount: 0,
            totalAmount: 0,
            currency,
            paymentProvider: 'FREE',
            paymentRef: `FREE-${Date.now()}`,
            paidAt: new Date(),
            expiresAt,
            items: { create: orderItemsData },
          },
          include: {
            items: { include: { ticketTier: true } },
            event: true,
            attendee: { select: { email: true, fullName: true } },
          },
        });

        if (requestedSeatIds.length > 0) {
          await tx.seat.updateMany({
            where: { id: { in: requestedSeatIds }, eventId: dto.eventId },
            data: {
              status: SeatStatus.BOOKED,
              bookedById: attendeeId,
              orderId: created.id,
            },
          });
        }

        await this.ticketService.issueTicketsForOrder(tx, {
          id: created.id,
          eventId: created.eventId,
          attendeeId: created.attendeeId,
          items: created.items,
        });

        return created;
      });

      for (const sid of requestedSeatIds) {
        await this.redis.del(`seat:${dto.eventId}:${sid}`);
        this.eventsGateway.emitSeatBooked(dto.eventId, sid);
      }

      for (const item of freeOrder.items) {
        const remaining = Math.max(
          0,
          item.ticketTier.capacity - item.ticketTier.soldCount,
        );
        this.eventsGateway.emitTicketCountUpdate(
          dto.eventId,
          item.tierId,
          remaining,
        );
      }
      this.eventsGateway.emitOrderStatus(attendeeId, freeOrder.id, 'COMPLETED');
      this.eventsGateway.emitDashboardUpdate(dto.eventId);

      await this.emailService.sendEmail(
        freeOrder.attendee.email,
        `Tickets Confirmed: ${freeOrder.event.title}`,
        'order_confirmation',
        { orderId: freeOrder.id },
      );

      return freeOrder;
    }

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          attendeeId,
          eventId: dto.eventId,
          couponId,
          status: OrderStatus.PENDING,
          subtotal,
          discountAmount,
          serviceFee,
          taxAmount,
          totalAmount,
          currency,
          expiresAt,
          items: { create: orderItemsData },
        },
        include: {
          items: { include: { ticketTier: true } },
          event: {
            select: {
              id: true,
              title: true,
              slug: true,
              startDatetime: true,
              venueName: true,
            },
          },
        },
      });

      if (requestedSeatIds.length > 0) {
        await tx.seat.updateMany({
          where: { id: { in: requestedSeatIds }, eventId: dto.eventId },
          data: { orderId: created.id },
        });
      }

      return created;
    });

    return {
      ...order,
      subtotal: Number(order.subtotal),
      discountAmount: Number(order.discountAmount),
      serviceFee: Number(order.serviceFee),
      taxAmount: Number(order.taxAmount),
      totalAmount: Number(order.totalAmount),
    };
  }

  async getMyOrders(attendeeId: string) {
    const orders = await this.prisma.order.findMany({
      where: { attendeeId },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            startDatetime: true,
            venueName: true,
          },
        },
        items: { include: { ticketTier: { select: { name: true } } } },
        issuedTickets: {
          select: { id: true, ticketCode: true, isCheckedIn: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((o) => ({
      ...o,
      subtotal: Number(o.subtotal),
      discountAmount: Number(o.discountAmount),
      taxAmount: Number(o.taxAmount),
      serviceFee: Number(o.serviceFee),
      totalAmount: Number(o.totalAmount),
      refundedAmount: Number(o.refundedAmount),
    }));
  }

  async getManageOrders(actorId: string, actorRole: Role, eventId?: string) {
    const where: Prisma.OrderWhereInput = {};

    if (actorRole === Role.ORGANIZER) {
      where.event = { organizerId: actorId };
    }

    if (eventId) {
      where.eventId = eventId;
    }

    const orders = await this.prisma.order.findMany({
      where,
      include: {
        attendee: { select: { id: true, fullName: true, email: true } },
        event: { select: { id: true, title: true, startDatetime: true } },
        items: { include: { ticketTier: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return orders.map((o) => ({
      ...o,
      totalAmount: Number(o.totalAmount),
      subtotal: Number(o.subtotal),
      discountAmount: Number(o.discountAmount),
      taxAmount: Number(o.taxAmount),
      serviceFee: Number(o.serviceFee),
      refundedAmount: Number(o.refundedAmount),
    }));
  }

  async getOrderById(orderId: string, actorId: string, actorRole: Role) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        event: {
          select: {
            id: true,
            organizerId: true,
            title: true,
            slug: true,
            startDatetime: true,
            venueName: true,
          },
        },
        items: {
          include: { ticketTier: { select: { name: true, price: true } } },
        },
        issuedTickets: true,
        attendee: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!order) throw new NotFoundException('Order not found');

    const isOwner = order.attendeeId === actorId;
    const isEventOrganizer = order.event.organizerId === actorId;
    if (!isOwner && !isEventOrganizer && actorRole !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('You do not have access to this order');
    }

    return {
      ...order,
      subtotal: Number(order.subtotal),
      discountAmount: Number(order.discountAmount),
      taxAmount: Number(order.taxAmount),
      serviceFee: Number(order.serviceFee),
      totalAmount: Number(order.totalAmount),
      refundedAmount: Number(order.refundedAmount),
    };
  }

  async cancelOrder(
    orderId: string,
    actorId: string,
    actorRole: Role,
    reason?: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { event: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const isOwner = order.attendeeId === actorId;
    const isAdminOrOrg =
      actorRole === Role.SUPER_ADMIN || order.event.organizerId === actorId;

    if (!isOwner && !isAdminOrOrg) {
      throw new ForbiddenException('Not authorized to cancel this order');
    }

    if (
      order.status === OrderStatus.PENDING ||
      order.status === OrderStatus.FAILED
    ) {
      const linkedSeats = await this.prisma.seat.findMany({
        where: { orderId: order.id },
        select: { id: true },
      });

      const updated = await this.prisma.$transaction(async (tx) => {
        const ord = await tx.order.update({
          where: { id: order.id },
          data: { status: OrderStatus.EXPIRED },
        });
        await tx.seat.updateMany({
          where: { orderId: order.id },
          data: {
            status: SeatStatus.AVAILABLE,
            orderId: null,
            bookedById: null,
          },
        });
        return ord;
      });

      for (const s of linkedSeats) {
        await this.redis.del(`seat:${order.eventId}:${s.id}`);
        this.eventsGateway.emitSeatReleased(order.eventId, s.id);
      }
      this.eventsGateway.emitOrderStatus(order.attendeeId, order.id, 'EXPIRED');
      return updated;
    }

    if (order.status !== OrderStatus.COMPLETED) {
      throw new BadRequestException(
        `Cannot cancel order in ${order.status} status`,
      );
    }

    const hoursUntilEvent =
      (order.event.startDatetime.getTime() - Date.now()) / (1000 * 60 * 60);

    let refundPercentage = 0;
    if (hoursUntilEvent > 7 * 24) refundPercentage = 1.0;
    else if (hoursUntilEvent >= 3 * 24) refundPercentage = 0.75;
    else if (hoursUntilEvent >= 24) refundPercentage = 0.5;
    else refundPercentage = actorRole === Role.SUPER_ADMIN ? 1.0 : 0;

    if (refundPercentage === 0) {
      throw new BadRequestException(
        'Refund window closed (less than 24 hours before event). Contact Super Admin for emergency override.',
      );
    }

    const refundableBase = Number(order.totalAmount) - Number(order.serviceFee);
    const refundAmount = Number(
      Math.max(0, refundableBase * refundPercentage).toFixed(2),
    );

    if (refundAmount === 0 || order.paymentProvider === 'FREE') {
      return this.prisma.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.REFUNDED, refundedAmount: 0 },
      });
    }

    return this.paymentService.processGatewayRefund(
      order.id,
      refundAmount,
      reason,
    );
  }

  async exportOrdersCsv(actorId: string, actorRole: Role, eventId?: string) {
    const orders = await this.getManageOrders(actorId, actorRole, eventId);
    const header = [
      'Order ID',
      'Attendee Name',
      'Attendee Email',
      'Event',
      'Status',
      'Subtotal',
      'Discount',
      'Total',
      'Created At',
    ].join(',');

    const rows = orders.map((o) =>
      [
        o.id,
        `"${(o.attendee?.fullName || '').replace(/"/g, '""')}"`,
        o.attendee?.email || '',
        `"${(o.event?.title || '').replace(/"/g, '""')}"`,
        o.status,
        o.subtotal,
        o.discountAmount,
        o.totalAmount,
        o.createdAt.toISOString(),
      ].join(','),
    );

    return [header, ...rows].join('\n');
  }
}
