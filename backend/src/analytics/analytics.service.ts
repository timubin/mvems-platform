import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { Role } from '@prisma/client';

@Injectable()
export class AnalyticsService {
  constructor(private prisma: PrismaService) {}

  async getEventDashboardMetrics(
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
        'You can only view analytics for your own events',
      );
    }

    const [totalOrders, revenueResult, ticketsSold, boothsSold] =
      await Promise.all([
        this.prisma.order.count({
          where: { eventId, status: 'COMPLETED' },
        }),
        this.prisma.order.aggregate({
          where: { eventId, status: 'COMPLETED' },
          _sum: { totalAmount: true },
        }),
        this.prisma.orderItem.aggregate({
          where: { order: { eventId, status: 'COMPLETED' } },
          _sum: { quantity: true },
        }),
        this.prisma.booth.count({
          where: { eventId, isAssigned: true },
        }),
      ]);

    return {
      totalRevenue: revenueResult._sum.totalAmount
        ? Number(revenueResult._sum.totalAmount)
        : 0,
      ticketsSold: ticketsSold._sum.quantity || 0,
      totalOrders,
      boothsSold,
    };
  }

  async getAttendeeListReport(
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
        'You can only export attendee lists for your own events',
      );
    }

    const orders = await this.prisma.order.findMany({
      where: { eventId, status: 'COMPLETED' },
      include: {
        attendee: {
          select: { fullName: true, email: true, phone: true },
        },
        items: {
          include: { ticketTier: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((order) => ({
      orderId: order.id,
      date: order.createdAt,
      attendeeName: order.attendee.fullName,
      attendeeEmail: order.attendee.email,
      phone: order.attendee.phone || 'N/A',
      ticketTypes: order.items
        .map((item) => `${item.quantity}x ${item.ticketTier.name}`)
        .join(', '),
      totalPaid: Number(order.totalAmount),
    }));
  }

  async getPlatformMetrics() {
    const [totalUsers, totalEvents, pendingApprovals, platformRevenue] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.event.count(),
        this.prisma.event.count({ where: { status: 'PENDING_REVIEW' } }),
        this.prisma.order.aggregate({
          where: { status: 'COMPLETED' },
          _sum: { serviceFee: true, totalAmount: true },
        }),
      ]);

    return {
      totalUsers,
      totalEvents,
      pendingApprovals,
      totalPlatformRevenue: platformRevenue._sum.serviceFee
        ? Number(platformRevenue._sum.serviceFee)
        : 0,
      totalGmv: platformRevenue._sum.totalAmount
        ? Number(platformRevenue._sum.totalAmount)
        : 0,
    };
  }
}
