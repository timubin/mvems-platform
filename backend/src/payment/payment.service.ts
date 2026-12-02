import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import Stripe from 'stripe';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis.service';
import { EventsGateway } from '../realtime/events.gateway';
import { TicketService } from '../ticket/ticket.service';
import { EmailService } from '../email/email.service';
import { OrderStatus, Prisma } from '@prisma/client';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private stripe: Stripe | null = null;

  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private eventsGateway: EventsGateway,
    private ticketService: TicketService,
    private emailService: EmailService,
  ) {
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (stripeKey && stripeKey.startsWith('sk_')) {
      this.stripe = new Stripe(stripeKey);
    }
  }

  getGatewayStatus() {
    return {
      stripeEnabled: !!this.stripe,
      sslcommerzEnabled: !!(
        process.env.SSLCOMMERZ_STORE_ID && process.env.SSLCOMMERZ_STORE_PASSWD
      ),
    };
  }

  async createPaymentIntent(orderId: string, requesterId: string) {
    if (!this.stripe) {
      throw new ServiceUnavailableException(
        'Stripe is not configured on the server. Set STRIPE_SECRET_KEY in backend/.env to process card payments.',
      );
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { event: true },
    });

    if (!order) throw new NotFoundException('Order not found');
    if (order.attendeeId !== requesterId) {
      throw new ForbiddenException('You can only pay for your own orders');
    }
    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException(
        `Order is ${order.status}, cannot initiate payment`,
      );
    }

    if (new Date() > order.expiresAt) {
      await this.prisma.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.EXPIRED },
      });
      throw new BadRequestException(
        'Order has expired. Please create a new booking.',
      );
    }

    const amountInCents = Math.round(Number(order.totalAmount) * 100);
    if (amountInCents <= 0) {
      throw new BadRequestException(
        'Zero-amount orders do not require payment',
      );
    }

    const intent = await this.stripe.paymentIntents.create(
      {
        amount: amountInCents,
        currency: order.currency.toLowerCase(),
        metadata: {
          orderId: order.id,
          eventId: order.eventId,
          attendeeId: order.attendeeId,
        },
        description: `MVEMS Tickets: ${order.event.title}`,
        automatic_payment_methods: { enabled: true },
      },
      { idempotencyKey: `pi_order_${order.id}` },
    );

    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.PROCESSING,
        paymentProvider: 'STRIPE',
        paymentRef: intent.id,
      },
    });

    await this.prisma.paymentTransaction.upsert({
      where: { providerRef: intent.id },
      update: { status: 'INITIATED' },
      create: {
        orderId: order.id,
        provider: 'STRIPE',
        providerRef: intent.id,
        amount: order.totalAmount,
        currency: order.currency,
        status: 'INITIATED',
      },
    });

    return {
      provider: 'STRIPE',
      paymentIntentId: intent.id,
      clientSecret: intent.client_secret,
    };
  }

  async handleStripeWebhook(signature: string, rawBody: Buffer) {
    if (!this.stripe) {
      throw new ServiceUnavailableException('Stripe is not configured');
    }

    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      throw new ServiceUnavailableException('STRIPE_WEBHOOK_SECRET is not set');
    }

    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        webhookSecret,
      );
    } catch (err) {
      this.logger.error('Stripe webhook signature verification failed', err);
      throw new BadRequestException('Invalid Stripe webhook signature');
    }

    const idempotencyKey = `webhook:stripe:${event.id}`;
    const isNew = await this.redis.setNx(idempotencyKey, '1', 24 * 60 * 60);
    if (!isNew) {
      return { received: true, duplicate: true };
    }

    if (event.type === 'payment_intent.succeeded') {
      const pi = event.data.object;
      const orderId = pi.metadata?.orderId;
      if (orderId) {
        await this.fulfillPaidOrder(
          orderId,
          'STRIPE',
          pi.id,
          pi.amount_received / 100,
          pi as unknown as Prisma.InputJsonValue,
        );
      }
    } else if (event.type === 'payment_intent.payment_failed') {
      const pi = event.data.object;
      const orderId = pi.metadata?.orderId;
      if (orderId) {
        await this.markOrderPaymentFailed(orderId, pi.id, pi);
      }
    }

    return { received: true };
  }

  async initSslCommerzSession(orderId: string, requesterId: string) {
    const storeId = process.env.SSLCOMMERZ_STORE_ID;
    const storePass = process.env.SSLCOMMERZ_STORE_PASSWD;
    if (!storeId || !storePass) {
      throw new ServiceUnavailableException(
        'SSLCommerz is not configured. Set SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWD in backend/.env.',
      );
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { attendee: true, event: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.attendeeId !== requesterId) {
      throw new ForbiddenException('You can only pay for your own orders');
    }
    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException(`Order is ${order.status}`);
    }

    const isSandbox = process.env.SSLCOMMERZ_SANDBOX !== 'false';
    const apiUrl = isSandbox
      ? 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php'
      : 'https://securepay.sslcommerz.com/gwprocess/v4/api.php';

    const backendUrl =
      process.env.BACKEND_PUBLIC_URL || 'http://localhost:3001';
    const frontendUrl =
      process.env.CORS_ORIGIN?.split(',')[0]?.trim() || 'http://localhost:3000';

    const tranId = `MVEMS-${order.id.slice(0, 8)}-${Date.now()}`;

    const form = new URLSearchParams({
      store_id: storeId,
      store_passwd: storePass,
      total_amount: Number(order.totalAmount).toFixed(2),
      currency: order.currency === 'USD' ? 'BDT' : order.currency,
      tran_id: tranId,
      success_url: `${backendUrl}/payment/sslcommerz/success?orderId=${order.id}`,
      fail_url: `${backendUrl}/payment/sslcommerz/fail?orderId=${order.id}`,
      cancel_url: `${frontendUrl}/checkout?eventId=${order.eventId}&cancelled=1`,
      ipn_url: `${backendUrl}/payment/sslcommerz/ipn`,
      product_name: order.event.title,
      product_category: 'EventTicket',
      product_profile: 'general',
      cus_name: order.attendee.fullName,
      cus_email: order.attendee.email,
      cus_phone: order.attendee.phone || '01700000000',
      cus_add1: 'Dhaka',
      cus_city: 'Dhaka',
      cus_country: 'Bangladesh',
      shipping_method: 'NO',
      value_a: order.id,
    });

    const resp = await fetch(apiUrl, {
      method: 'POST',
      body: form,
    });
    const data = (await resp.json()) as {
      status?: string;
      GatewayPageURL?: string;
      failedreason?: string;
    };

    if (data.status !== 'SUCCESS' || !data.GatewayPageURL) {
      throw new BadRequestException(
        data.failedreason || 'Failed to initialize SSLCommerz payment session',
      );
    }

    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.PROCESSING,
        paymentProvider: 'SSLCOMMERZ',
        paymentRef: tranId,
      },
    });

    await this.prisma.paymentTransaction.create({
      data: {
        orderId: order.id,
        provider: 'SSLCOMMERZ',
        providerRef: tranId,
        amount: order.totalAmount,
        currency: order.currency,
        status: 'INITIATED',
      },
    });

    return {
      provider: 'SSLCOMMERZ',
      gatewayUrl: data.GatewayPageURL,
      tranId,
    };
  }

  async verifyAndCompleteSslCommerz(
    orderId: string,
    valId?: string,
    tranId?: string,
  ) {
    const storeId = process.env.SSLCOMMERZ_STORE_ID;
    const storePass = process.env.SSLCOMMERZ_STORE_PASSWD;
    if (!storeId || !storePass || !valId) {
      throw new BadRequestException('Missing SSLCommerz validation data');
    }

    const isSandbox = process.env.SSLCOMMERZ_SANDBOX !== 'false';
    const validatorBase = isSandbox
      ? 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php'
      : 'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php';

    const url = `${validatorBase}?val_id=${encodeURIComponent(valId)}&store_id=${encodeURIComponent(storeId)}&store_passwd=${encodeURIComponent(storePass)}&v=1&format=json`;
    const resp = await fetch(url);
    const validation = (await resp.json()) as {
      status?: string;
      amount?: string;
      tran_id?: string;
    };

    if (validation.status !== 'VALID' && validation.status !== 'VALIDATED') {
      throw new BadRequestException('SSLCommerz transaction validation failed');
    }

    return this.fulfillPaidOrder(
      orderId,
      'SSLCOMMERZ',
      tranId || validation.tran_id || valId,
      Number(validation.amount || 0),
      validation,
    );
  }

  async fulfillPaidOrder(
    orderId: string,
    provider: string,
    providerRef: string,
    paidAmount: number,
    rawPayload?: Prisma.InputJsonValue,
  ) {
    const completedOrder = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          items: { include: { ticketTier: true } },
          attendee: true,
          event: true,
        },
      });

      if (!order) throw new NotFoundException('Order not found');
      if (order.status === OrderStatus.COMPLETED) {
        return {
          updated: order,
          bookedSeats: [] as { id: string }[],
          alreadyCompleted: true,
        };
      }

      for (const item of order.items) {
        await tx.ticketTier.update({
          where: { id: item.tierId },
          data: { soldCount: { increment: item.quantity } },
        });
      }

      if (order.couponId) {
        await tx.coupon.update({
          where: { id: order.couponId },
          data: { usesCount: { increment: 1 } },
        });
      }

      await tx.seat.updateMany({
        where: { orderId: order.id },
        data: { status: 'BOOKED', bookedById: order.attendeeId },
      });

      const updated = await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.COMPLETED,
          paymentProvider: provider,
          paymentRef: providerRef,
          paidAt: new Date(),
        },
        include: {
          items: { include: { ticketTier: true } },
          attendee: true,
          event: true,
        },
      });

      await tx.paymentTransaction.upsert({
        where: { providerRef },
        update: {
          status: 'SUCCEEDED',
          rawPayload,
        },
        create: {
          orderId: order.id,
          provider,
          providerRef,
          amount: paidAmount || order.totalAmount,
          currency: order.currency,
          status: 'SUCCEEDED',
          rawPayload,
        },
      });

      await this.ticketService.issueTicketsForOrder(tx, {
        id: updated.id,
        eventId: updated.eventId,
        attendeeId: updated.attendeeId,
        items: updated.items,
      });

      const bookedSeats = await tx.seat.findMany({
        where: { orderId: updated.id },
        select: { id: true },
      });

      return { updated, bookedSeats, alreadyCompleted: false };
    });

    if (completedOrder.alreadyCompleted) {
      return completedOrder.updated;
    }

    for (const s of completedOrder.bookedSeats) {
      await this.redis.del(`seat:${completedOrder.updated.eventId}:${s.id}`);
      this.eventsGateway.emitSeatBooked(completedOrder.updated.eventId, s.id);
    }

    for (const item of completedOrder.updated.items) {
      const remaining = Math.max(
        0,
        item.ticketTier.capacity - item.ticketTier.soldCount,
      );
      this.eventsGateway.emitTicketCountUpdate(
        completedOrder.updated.eventId,
        item.tierId,
        remaining,
      );
    }

    this.eventsGateway.emitOrderStatus(
      completedOrder.updated.attendeeId,
      completedOrder.updated.id,
      'COMPLETED',
    );
    this.eventsGateway.emitDashboardUpdate(completedOrder.updated.eventId);

    await this.emailService.sendEmail(
      completedOrder.updated.attendee.email,
      `Tickets Confirmed: ${completedOrder.updated.event.title}`,
      'order_confirmation',
      { orderId: completedOrder.updated.id },
    );

    return completedOrder.updated;
  }

  private async markOrderPaymentFailed(
    orderId: string,
    providerRef: string,
    rawPayload: unknown,
  ) {
    await this.prisma.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.FAILED },
    });

    await this.prisma.paymentTransaction.upsert({
      where: { providerRef },
      update: {
        status: 'FAILED',
        rawPayload: rawPayload as Prisma.InputJsonValue,
      },
      create: {
        orderId,
        provider: 'STRIPE',
        providerRef,
        amount: 0,
        currency: 'USD',
        status: 'FAILED',
        rawPayload: rawPayload as Prisma.InputJsonValue,
      },
    });
  }

  async processGatewayRefund(
    orderId: string,
    refundAmount: number,
    reason?: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (
      order.status !== OrderStatus.COMPLETED &&
      order.status !== OrderStatus.REFUND_REQUESTED
    ) {
      throw new BadRequestException('Only completed orders can be refunded');
    }

    if (order.paymentProvider === 'STRIPE' && order.paymentRef) {
      if (!this.stripe) {
        throw new ServiceUnavailableException(
          'Stripe is not configured for refunds',
        );
      }
      await this.stripe.refunds.create({
        payment_intent: order.paymentRef,
        amount: Math.round(refundAmount * 100),
        reason: 'requested_by_customer',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const ord = await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.REFUNDED,
          refundedAmount: refundAmount,
        },
        include: { items: true },
      });

      for (const item of ord.items) {
        await tx.ticketTier.update({
          where: { id: item.tierId },
          data: { soldCount: { decrement: item.quantity } },
        });
      }

      if (ord.paymentRef) {
        await tx.paymentTransaction.updateMany({
          where: { providerRef: ord.paymentRef },
          data: {
            status: 'REFUNDED',
            refundedAmount: refundAmount,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: ord.attendeeId,
          action: 'ORDER_REFUNDED',
          targetType: 'Order',
          targetId: ord.id,
          metadata: { refundAmount, reason },
        },
      });

      return ord;
    });

    return updated;
  }
}
