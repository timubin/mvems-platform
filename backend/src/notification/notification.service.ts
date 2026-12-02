import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { EmailService } from '../email/email.service';
import { Role } from '@prisma/client';

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private prisma: PrismaService,
    private emailService: EmailService,
  ) {}

  async sendBookingConfirmation(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        attendee: true,
        event: true,
      },
    });

    if (!order) {
      this.logger.error(`Order ${orderId} not found for notification.`);
      return false;
    }

    return this.emailService.sendEmail(
      order.attendee.email,
      `Your Tickets for ${order.event.title} are confirmed!`,
      'order_confirmation',
      { orderId: order.id },
    );
  }

  async sendVendorApplicationStatus(
    vendorId: string,
    eventName: string,
    status: string,
  ) {
    const vendor = await this.prisma.user.findUnique({
      where: { id: vendorId },
    });
    if (!vendor) return false;

    return this.emailService.sendEmail(
      vendor.email,
      `Vendor Application Update: ${eventName}`,
      'vendor_status',
      { eventName, status },
    );
  }

  async broadcastToEventAttendees(
    actorId: string,
    actorRole: Role,
    eventId: string,
    subject: string,
    message: string,
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Event not found');
    if (actorRole !== Role.SUPER_ADMIN && event.organizerId !== actorId) {
      throw new ForbiddenException(
        'You can only broadcast messages for your own events',
      );
    }

    const completedOrders = await this.prisma.order.findMany({
      where: { eventId, status: 'COMPLETED' },
      include: { attendee: { select: { email: true } } },
    });

    const emails = Array.from(
      new Set(completedOrders.map((o) => o.attendee.email)),
    );

    await Promise.all(
      emails.map((email) =>
        this.emailService.sendEmail(email, subject, 'event_broadcast', {
          eventTitle: event.title,
          message,
        }),
      ),
    );

    await this.prisma.auditLog.create({
      data: {
        userId: actorId,
        action: 'EVENT_BROADCAST_SENT',
        targetType: 'Event',
        targetId: eventId,
        metadata: { recipientCount: emails.length, subject },
      },
    });

    return { sentCount: emails.length };
  }

  async getMyNotifications(userId: string) {
    return this.prisma.auditLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
  }
}
