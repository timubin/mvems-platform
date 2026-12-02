import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { EventStatus, Prisma, Role } from '@prisma/client';
import { CreateEventDto, UpdateEventDto } from './dto/event.dto';

@Injectable()
export class EventService {
  constructor(private prisma: PrismaService) {}

  async createEvent(organizerId: string, data: CreateEventDto) {
    const existing = await this.prisma.event.findUnique({
      where: { slug: data.slug.trim().toLowerCase() },
    });
    if (existing) {
      throw new ConflictException('An event with this slug already exists');
    }

    const start = new Date(data.startDatetime);
    const end = new Date(data.endDatetime);
    if (end <= start) {
      throw new BadRequestException('End date must be after start date');
    }

    const event = await this.prisma.event.create({
      data: {
        organizer: { connect: { id: organizerId } },
        title: data.title.trim(),
        slug: data.slug.trim().toLowerCase(),
        description: data.description,
        category: data.category || 'General',
        coverImage: data.coverImage,
        type: data.type || 'PUBLIC',
        format: data.format || 'PHYSICAL',
        startDatetime: start,
        endDatetime: end,
        timezone: data.timezone || 'UTC',
        venueName: data.venueName,
        capacity: data.capacity ?? 0,
        status: EventStatus.DRAFT,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: organizerId,
        action: 'EVENT_CREATED',
        targetType: 'Event',
        targetId: event.id,
      },
    });

    return event;
  }

  async getAllPublicEvents(page = 1, limit = 10, search?: string) {
    const skip = (page - 1) * limit;

    const where: Prisma.EventWhereInput = {
      type: 'PUBLIC',
      status: { in: [EventStatus.PUBLISHED, EventStatus.LIVE] },
    };

    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { category: { contains: q, mode: 'insensitive' } },
        { venueName: { contains: q, mode: 'insensitive' } },
      ];
    }

    const events = await this.prisma.event.findMany({
      where,
      skip,
      take: limit,
      include: {
        organizer: {
          select: { fullName: true, businessName: true, isVerified: true },
        },
        tickets: {
          select: {
            id: true,
            name: true,
            price: true,
            type: true,
            capacity: true,
            soldCount: true,
          },
        },
      },
      orderBy: {
        startDatetime: 'asc',
      },
    });

    return events.map((event) => ({
      ...event,
      tickets: event.tickets.map((t) => ({
        ...t,
        price: Number(t.price),
      })),
    }));
  }

  async getOrganizerEvents(userId: string, role: Role) {
    const where: Prisma.EventWhereInput =
      role === Role.SUPER_ADMIN ? {} : { organizerId: userId };

    const events = await this.prisma.event.findMany({
      where,
      include: {
        organizer: {
          select: { id: true, fullName: true, email: true, businessName: true },
        },
        _count: {
          select: { orders: true, tickets: true, booths: true, staff: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return events;
  }

  async getPendingApprovalEvents() {
    return this.prisma.event.findMany({
      where: { status: EventStatus.PENDING_REVIEW },
      include: {
        organizer: {
          select: {
            id: true,
            fullName: true,
            email: true,
            businessName: true,
            isVerified: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async getEventById(id: string) {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: {
        tickets: { where: { isHidden: false }, orderBy: { price: 'asc' } },
        sessions: true,
        speakers: true,
        booths: true,
        organizer: {
          select: {
            id: true,
            fullName: true,
            businessName: true,
            avatarUrl: true,
            isVerified: true,
          },
        },
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return {
      ...event,
      tickets: event.tickets.map((t) => ({
        ...t,
        price: Number(t.price),
        earlyBirdPrice: t.earlyBirdPrice ? Number(t.earlyBirdPrice) : null,
      })),
      booths: event.booths.map((b) => ({
        ...b,
        rentalFee: Number(b.rentalFee),
      })),
    };
  }

  async getEventBySlug(slug: string) {
    const event = await this.prisma.event.findUnique({
      where: { slug },
      include: {
        tickets: true,
        sessions: true,
        speakers: true,
        booths: true,
        organizer: {
          select: {
            id: true,
            fullName: true,
            businessName: true,
            avatarUrl: true,
            isVerified: true,
          },
        },
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return {
      ...event,
      tickets: event.tickets.map((t) => ({
        ...t,
        price: Number(t.price),
      })),
      booths: event.booths.map((b) => ({
        ...b,
        rentalFee: Number(b.rentalFee),
      })),
    };
  }

  async updateEvent(
    eventId: string,
    actorId: string,
    actorRole: Role,
    data: UpdateEventDto,
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Event not found');

    if (actorRole !== Role.SUPER_ADMIN && event.organizerId !== actorId) {
      throw new ForbiddenException('You can only edit your own events');
    }

    return this.prisma.event.update({
      where: { id: eventId },
      data: {
        ...(data.title !== undefined && { title: data.title.trim() }),
        ...(data.description !== undefined && {
          description: data.description,
        }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.coverImage !== undefined && { coverImage: data.coverImage }),
        ...(data.format !== undefined && { format: data.format }),
        ...(data.startDatetime !== undefined && {
          startDatetime: new Date(data.startDatetime),
        }),
        ...(data.endDatetime !== undefined && {
          endDatetime: new Date(data.endDatetime),
        }),
        ...(data.venueName !== undefined && { venueName: data.venueName }),
        ...(data.capacity !== undefined && { capacity: data.capacity }),
      },
    });
  }

  async submitForReview(eventId: string, actorId: string, actorRole: Role) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Event not found');

    if (actorRole !== Role.SUPER_ADMIN && event.organizerId !== actorId) {
      throw new ForbiddenException('You can only submit your own events');
    }

    const nextStatus =
      actorRole === Role.SUPER_ADMIN
        ? EventStatus.PUBLISHED
        : EventStatus.PENDING_REVIEW;

    const updated = await this.prisma.event.update({
      where: { id: eventId },
      data: { status: nextStatus },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: actorId,
        action: 'EVENT_SUBMITTED_FOR_REVIEW',
        targetType: 'Event',
        targetId: eventId,
        metadata: { status: nextStatus },
      },
    });

    return updated;
  }

  async approveEvent(adminId: string, eventId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Event not found');

    const updated = await this.prisma.event.update({
      where: { id: eventId },
      data: { status: EventStatus.PUBLISHED },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_EVENT_APPROVED',
        targetType: 'Event',
        targetId: eventId,
      },
    });

    return updated;
  }

  async rejectEvent(adminId: string, eventId: string, reason?: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Event not found');

    const updated = await this.prisma.event.update({
      where: { id: eventId },
      data: { status: EventStatus.DRAFT },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_EVENT_REJECTED',
        targetType: 'Event',
        targetId: eventId,
        metadata: { reason: reason || 'Returned to draft by administrator' },
      },
    });

    return updated;
  }

  async deleteEvent(eventId: string, actorId: string, actorRole: Role) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: { _count: { select: { orders: true } } },
    });
    if (!event) throw new NotFoundException('Event not found');

    if (actorRole !== Role.SUPER_ADMIN && event.organizerId !== actorId) {
      throw new ForbiddenException('You can only delete your own events');
    }

    if (event._count.orders > 0) {
      return this.prisma.event.update({
        where: { id: eventId },
        data: { status: EventStatus.CANCELLED },
      });
    }

    await this.prisma.event.delete({ where: { id: eventId } });
    return { message: 'Event deleted successfully' };
  }

  async getUpcomingSessions() {
    return this.prisma.eventSession.findMany({
      where: {
        event: {
          status: { in: [EventStatus.PUBLISHED, EventStatus.LIVE] },
        },
      },
      include: {
        event: { select: { id: true, title: true, slug: true } },
      },
      orderBy: { startTime: 'asc' },
    });
  }

  async getMySchedule(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        savedSessions: {
          include: {
            event: { select: { id: true, title: true, slug: true } },
          },
          orderBy: { startTime: 'asc' },
        },
      },
    });
    return user?.savedSessions || [];
  }

  async saveSessionToSchedule(userId: string, sessionId: string) {
    const session = await this.prisma.eventSession.findUnique({
      where: { id: sessionId },
    });
    if (!session) throw new NotFoundException('Session not found');

    await this.prisma.user.update({
      where: { id: userId },
      data: { savedSessions: { connect: { id: sessionId } } },
    });

    return { saved: true, sessionId };
  }

  async removeSessionFromSchedule(userId: string, sessionId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { savedSessions: { disconnect: { id: sessionId } } },
    });

    return { removed: true, sessionId };
  }
}
