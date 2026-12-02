import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { EventsGateway } from '../realtime/events.gateway';
import { Prisma, Role, TicketType } from '@prisma/client';
import { createHmac, randomBytes } from 'crypto';
import * as QRCode from 'qrcode';
import {
  CheckInTicketDto,
  CreateCouponDto,
  CreateTicketTierDto,
  UpdateTicketTierDto,
} from './dto/ticket.dto';

@Injectable()
export class TicketService {
  constructor(
    private prisma: PrismaService,
    private eventsGateway: EventsGateway,
  ) {}

  private signTicketCode(
    ticketCode: string,
    orderId: string,
    eventId: string,
  ): string {
    const secret = process.env.JWT_SECRET || 'mvems-ticket-hmac-secret';
    return createHmac('sha256', secret)
      .update(`${ticketCode}:${orderId}:${eventId}`)
      .digest('hex');
  }

  private async verifyEventOwnership(
    eventId: string,
    actorId: string,
    actorRole: Role,
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Event not found');
    if (actorRole !== Role.SUPER_ADMIN && event.organizerId !== actorId) {
      throw new ForbiddenException(
        'You can only manage tickets for your own events',
      );
    }
    return event;
  }

  async createTier(actorId: string, actorRole: Role, dto: CreateTicketTierDto) {
    await this.verifyEventOwnership(dto.eventId, actorId, actorRole);

    const saleStart = new Date(dto.saleStart);
    const saleEnd = new Date(dto.saleEnd);
    if (saleEnd <= saleStart) {
      throw new BadRequestException('Sale end must be after sale start');
    }

    const tierType =
      dto.type || (dto.price === 0 ? TicketType.FREE : TicketType.PAID);

    const tier = await this.prisma.ticketTier.create({
      data: {
        eventId: dto.eventId,
        name: dto.name.trim(),
        description: dto.description?.trim(),
        price: dto.price,
        currency: dto.currency || 'USD',
        capacity: dto.capacity,
        type: tierType,
        saleStart,
        saleEnd,
        earlyBirdPrice: dto.earlyBirdPrice,
        earlyBirdUntil: dto.earlyBirdUntil
          ? new Date(dto.earlyBirdUntil)
          : null,
        minPerOrder: dto.minPerOrder ?? 1,
        maxPerOrder: dto.maxPerOrder ?? 10,
        isHidden: dto.isHidden ?? false,
      },
    });

    return { ...tier, price: Number(tier.price) };
  }

  async getEventTiers(eventId: string, includeHidden = false) {
    const tiers = await this.prisma.ticketTier.findMany({
      where: {
        eventId,
        ...(includeHidden ? {} : { isHidden: false }),
      },
      orderBy: { price: 'asc' },
    });

    return tiers.map((t) => ({
      ...t,
      price: Number(t.price),
      earlyBirdPrice: t.earlyBirdPrice ? Number(t.earlyBirdPrice) : null,
      remaining: Math.max(0, t.capacity - t.soldCount),
    }));
  }

  async updateTier(
    tierId: string,
    actorId: string,
    actorRole: Role,
    dto: UpdateTicketTierDto,
  ) {
    const tier = await this.prisma.ticketTier.findUnique({
      where: { id: tierId },
    });
    if (!tier) throw new NotFoundException('Ticket tier not found');
    await this.verifyEventOwnership(tier.eventId, actorId, actorRole);

    if (dto.capacity !== undefined && dto.capacity < tier.soldCount) {
      throw new BadRequestException(
        `Capacity cannot be less than already sold tickets (${tier.soldCount})`,
      );
    }

    const updated = await this.prisma.ticketTier.update({
      where: { id: tierId },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.price !== undefined && { price: dto.price }),
        ...(dto.capacity !== undefined && { capacity: dto.capacity }),
        ...(dto.saleStart !== undefined && {
          saleStart: new Date(dto.saleStart),
        }),
        ...(dto.saleEnd !== undefined && { saleEnd: new Date(dto.saleEnd) }),
        ...(dto.earlyBirdPrice !== undefined && {
          earlyBirdPrice: dto.earlyBirdPrice,
        }),
        ...(dto.earlyBirdUntil !== undefined && {
          earlyBirdUntil: new Date(dto.earlyBirdUntil),
        }),
        ...(dto.isHidden !== undefined && { isHidden: dto.isHidden }),
      },
    });

    return { ...updated, price: Number(updated.price) };
  }

  async deleteTier(tierId: string, actorId: string, actorRole: Role) {
    const tier = await this.prisma.ticketTier.findUnique({
      where: { id: tierId },
    });
    if (!tier) throw new NotFoundException('Ticket tier not found');
    await this.verifyEventOwnership(tier.eventId, actorId, actorRole);

    if (tier.soldCount > 0) {
      throw new BadRequestException(
        'Cannot delete a ticket tier with sold tickets',
      );
    }

    await this.prisma.ticketTier.delete({ where: { id: tierId } });
    return { message: 'Ticket tier deleted' };
  }

  async createCoupon(actorId: string, actorRole: Role, dto: CreateCouponDto) {
    if (dto.eventId) {
      await this.verifyEventOwnership(dto.eventId, actorId, actorRole);
    } else if (actorRole !== Role.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Only Super Admin can create global platform coupons',
      );
    }

    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.coupon.findUnique({
      where: { code: normalizedCode },
    });
    if (existing) {
      throw new ConflictException(
        `Coupon code ${normalizedCode} already exists`,
      );
    }

    const coupon = await this.prisma.coupon.create({
      data: {
        eventId: dto.eventId || null,
        code: normalizedCode,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        maxUses: dto.maxUses ?? 0,
        perUserLimit: dto.perUserLimit ?? 1,
        minOrderAmount: dto.minOrderAmount ?? 0,
        validFrom: new Date(dto.validFrom),
        validUntil: new Date(dto.validUntil),
      },
    });

    return {
      ...coupon,
      discountValue: Number(coupon.discountValue),
      minOrderAmount: Number(coupon.minOrderAmount),
    };
  }

  async getEventCoupons(actorId: string, actorRole: Role, eventId: string) {
    await this.verifyEventOwnership(eventId, actorId, actorRole);
    const coupons = await this.prisma.coupon.findMany({
      where: { eventId },
      orderBy: { validUntil: 'desc' },
    });

    return coupons.map((c) => ({
      ...c,
      discountValue: Number(c.discountValue),
      minOrderAmount: Number(c.minOrderAmount),
    }));
  }

  async validateCoupon(
    code: string,
    eventId: string,
    subtotal: number,
    userId?: string,
  ) {
    const normalizedCode = code.trim().toUpperCase();
    const coupon = await this.prisma.coupon.findUnique({
      where: { code: normalizedCode },
    });

    if (!coupon || (coupon.eventId && coupon.eventId !== eventId)) {
      throw new NotFoundException('Invalid coupon code for this event');
    }

    const now = new Date();
    if (now < coupon.validFrom || now > coupon.validUntil) {
      throw new BadRequestException('Coupon is expired or not yet active');
    }

    if (coupon.maxUses > 0 && coupon.usesCount >= coupon.maxUses) {
      throw new BadRequestException('Coupon redemption limit reached');
    }

    if (subtotal < Number(coupon.minOrderAmount)) {
      throw new BadRequestException(
        `Minimum order subtotal of $${Number(coupon.minOrderAmount).toFixed(2)} required`,
      );
    }

    if (userId) {
      const userUses = await this.prisma.order.count({
        where: {
          attendeeId: userId,
          couponId: coupon.id,
          status: { in: ['PENDING', 'PROCESSING', 'COMPLETED'] },
        },
      });
      if (userUses >= coupon.perUserLimit) {
        throw new BadRequestException(
          'You have reached the usage limit for this coupon',
        );
      }
    }

    let discountAmount = 0;
    if (coupon.discountType === 'PERCENTAGE') {
      discountAmount = (subtotal * Number(coupon.discountValue)) / 100;
    } else {
      discountAmount = Number(coupon.discountValue);
    }

    if (discountAmount > subtotal) discountAmount = subtotal;
    discountAmount = Number(discountAmount.toFixed(2));

    return {
      valid: true,
      couponId: coupon.id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: Number(coupon.discountValue),
      discountAmount,
    };
  }

  async issueTicketsForOrder(
    tx: Prisma.TransactionClient,
    order: {
      id: string;
      eventId: string;
      attendeeId: string;
      items: { tierId: string; quantity: number }[];
    },
  ) {
    const existing = await tx.issuedTicket.findMany({
      where: { orderId: order.id },
    });
    if (existing.length > 0) return existing;

    const toCreate: Prisma.IssuedTicketCreateManyInput[] = [];
    for (const item of order.items) {
      for (let i = 0; i < item.quantity; i++) {
        const ticketCode = `MVEMS-${randomBytes(4).toString('hex').toUpperCase()}`;
        const qrSignature = this.signTicketCode(
          ticketCode,
          order.id,
          order.eventId,
        );
        toCreate.push({
          orderId: order.id,
          tierId: item.tierId,
          eventId: order.eventId,
          attendeeId: order.attendeeId,
          ticketCode,
          qrSignature,
        });
      }
    }

    await tx.issuedTicket.createMany({ data: toCreate });
    return tx.issuedTicket.findMany({
      where: { orderId: order.id },
      include: { ticketTier: { select: { name: true, price: true } } },
    });
  }

  async getMyTickets(attendeeId: string) {
    const tickets = await this.prisma.issuedTicket.findMany({
      where: { attendeeId },
      include: {
        ticketTier: { select: { name: true, price: true, type: true } },
        order: {
          select: {
            id: true,
            status: true,
            totalAmount: true,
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
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(
      tickets.map(async (t) => {
        const qrPayload = JSON.stringify({
          ticketCode: t.ticketCode,
          orderId: t.orderId,
          eventId: t.eventId,
          sig: t.qrSignature,
        });
        const qrDataUrl = await QRCode.toDataURL(qrPayload);
        return {
          ...t,
          qrDataUrl,
        };
      }),
    );
  }

  async transferTicket(
    attendeeId: string,
    ticketId: string,
    recipientEmail: string,
  ) {
    const ticket = await this.prisma.issuedTicket.findUnique({
      where: { id: ticketId },
      include: { order: true },
    });

    if (!ticket) throw new NotFoundException('Ticket not found');
    if (ticket.attendeeId !== attendeeId) {
      throw new ForbiddenException('You can only transfer your own tickets');
    }
    if (ticket.isCheckedIn) {
      throw new BadRequestException(
        'Cannot transfer an already checked-in ticket',
      );
    }
    if (ticket.order.status !== 'COMPLETED') {
      throw new BadRequestException(
        'Only confirmed tickets can be transferred',
      );
    }

    const recipient = await this.prisma.user.findUnique({
      where: { email: recipientEmail.trim().toLowerCase() },
    });
    if (!recipient || !recipient.isActive) {
      throw new BadRequestException(
        'Recipient user account not found or is suspended',
      );
    }

    const updated = await this.prisma.issuedTicket.update({
      where: { id: ticketId },
      data: { attendeeId: recipient.id },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: attendeeId,
        action: 'TICKET_TRANSFERRED',
        targetType: 'IssuedTicket',
        targetId: ticketId,
        metadata: { toUserId: recipient.id, toEmail: recipient.email },
      },
    });

    return {
      message: `Ticket ${ticket.ticketCode} transferred to ${recipient.email}`,
      ticket: updated,
    };
  }

  private async verifyCheckInPermission(
    eventId: string,
    actorId: string,
    actorRole: Role,
  ) {
    if (actorRole === Role.SUPER_ADMIN) return;

    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { organizerId: true },
    });
    if (!event) throw new NotFoundException('Event not found');

    if (actorRole === Role.ORGANIZER && event.organizerId === actorId) {
      return;
    }

    if (actorRole === Role.STAFF) {
      const assigned = await this.prisma.eventStaff.findUnique({
        where: { eventId_userId: { eventId, userId: actorId } },
      });
      if (assigned) return;
    }

    throw new ForbiddenException(
      'You are not authorized to check in attendees for this event',
    );
  }

  async checkInTicket(actorId: string, actorRole: Role, dto: CheckInTicketDto) {
    let ticketCode = dto.ticketCode.trim();
    let qrSignature = dto.qrSignature;

    // Support scanning raw QR JSON directly
    if (ticketCode.startsWith('{')) {
      try {
        const parsed = JSON.parse(ticketCode) as {
          ticketCode?: string;
          sig?: string;
        };
        if (parsed.ticketCode) ticketCode = parsed.ticketCode;
        if (parsed.sig && !qrSignature) qrSignature = parsed.sig;
      } catch {
        throw new BadRequestException('Invalid QR JSON payload');
      }
    }

    const ticket = await this.prisma.issuedTicket.findUnique({
      where: { ticketCode },
      include: {
        ticketTier: { select: { name: true } },
        order: {
          select: {
            status: true,
            attendee: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
    });

    if (!ticket) {
      throw new NotFoundException(`Ticket "${ticketCode}" not found`);
    }

    if (dto.eventId && ticket.eventId !== dto.eventId) {
      throw new BadRequestException(
        'Ticket does not belong to the selected event',
      );
    }

    await this.verifyCheckInPermission(ticket.eventId, actorId, actorRole);

    if (ticket.order.status !== 'COMPLETED') {
      throw new BadRequestException(
        `Ticket order is ${ticket.order.status} and cannot be admitted`,
      );
    }

    if (qrSignature) {
      const expected = this.signTicketCode(
        ticket.ticketCode,
        ticket.orderId,
        ticket.eventId,
      );
      if (qrSignature !== expected) {
        throw new BadRequestException('Invalid QR cryptographic signature');
      }
    }

    if (ticket.isCheckedIn && !dto.override) {
      throw new ConflictException(
        `Ticket ${ticket.ticketCode} was already checked in at ${ticket.checkedInAt?.toISOString()}`,
      );
    }

    const updated = await this.prisma.issuedTicket.update({
      where: { id: ticket.id },
      data: {
        isCheckedIn: true,
        checkedInAt: new Date(),
        checkedInById: actorId,
      },
      include: {
        ticketTier: { select: { name: true } },
      },
    });

    const [totalIssued, checkedInCount, attendeeUser] = await Promise.all([
      this.prisma.issuedTicket.count({ where: { eventId: ticket.eventId } }),
      this.prisma.issuedTicket.count({
        where: { eventId: ticket.eventId, isCheckedIn: true },
      }),
      this.prisma.user.findUnique({
        where: { id: ticket.attendeeId },
        select: { fullName: true, email: true },
      }),
    ]);

    await this.prisma.auditLog.create({
      data: {
        userId: actorId,
        action: 'ATTENDEE_CHECKED_IN',
        targetType: 'IssuedTicket',
        targetId: ticket.id,
        metadata: {
          ticketCode: ticket.ticketCode,
          eventId: ticket.eventId,
          override: !!dto.override,
        },
      },
    });

    const attendeeName =
      attendeeUser?.fullName || ticket.order.attendee.fullName || 'Attendee';

    this.eventsGateway.emitCheckInUpdate(ticket.eventId, {
      ticketId: updated.id,
      ticketCode: updated.ticketCode,
      attendeeName,
      tierName: updated.ticketTier.name,
      checkedInAt: (updated.checkedInAt || new Date()).toISOString(),
      checkedInCount,
      totalIssued,
    });
    this.eventsGateway.emitDashboardUpdate(ticket.eventId);

    return {
      message: `${attendeeName} checked in successfully`,
      ticket: updated,
      attendeeName,
      attendeeEmail: attendeeUser?.email || ticket.order.attendee.email,
      checkedInCount,
      totalIssued,
    };
  }

  async getEventCheckIns(eventId: string, actorId: string, actorRole: Role) {
    await this.verifyCheckInPermission(eventId, actorId, actorRole);

    const tickets = await this.prisma.issuedTicket.findMany({
      where: { eventId },
      include: {
        ticketTier: { select: { name: true } },
        order: {
          select: {
            attendee: { select: { fullName: true, email: true, phone: true } },
          },
        },
      },
      orderBy: [{ isCheckedIn: 'desc' }, { checkedInAt: 'desc' }],
    });

    const checkedInCount = tickets.filter((t) => t.isCheckedIn).length;

    return {
      eventId,
      totalIssued: tickets.length,
      checkedInCount,
      checkInRate:
        tickets.length > 0
          ? Math.round((checkedInCount / tickets.length) * 100)
          : 0,
      tickets: tickets.map((t) => ({
        id: t.id,
        ticketCode: t.ticketCode,
        tierName: t.ticketTier.name,
        isCheckedIn: t.isCheckedIn,
        checkedInAt: t.checkedInAt,
        attendeeName: t.order.attendee.fullName,
        attendeeEmail: t.order.attendee.email,
        phone: t.order.attendee.phone || 'N/A',
      })),
    };
  }
}
