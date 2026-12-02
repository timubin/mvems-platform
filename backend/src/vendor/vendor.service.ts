import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { NotificationService } from '../notification/notification.service';
import { EventStatus, Prisma, Role, VendorAppStatus } from '@prisma/client';
import { ApplyVendorDto, CreateBoothDto } from './dto/vendor.dto';

@Injectable()
export class VendorService {
  constructor(
    private prisma: PrismaService,
    private notificationService: NotificationService,
  ) {}

  async getOpenVendorCalls() {
    const events = await this.prisma.event.findMany({
      where: {
        status: { in: [EventStatus.PUBLISHED, EventStatus.LIVE] },
      },
      include: {
        organizer: {
          select: { fullName: true, businessName: true, isVerified: true },
        },
        booths: {
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { startDatetime: 'asc' },
    });

    return events.map((ev) => ({
      ...ev,
      booths: ev.booths.map((b) => ({
        ...b,
        rentalFee: Number(b.rentalFee),
      })),
    }));
  }

  async applyForBooth(vendorId: string, dto: ApplyVendorDto) {
    const event = await this.prisma.event.findUnique({
      where: { id: dto.eventId },
    });
    if (!event) throw new NotFoundException('Event not found');

    const vendorUser = await this.prisma.user.findUnique({
      where: { id: vendorId },
      select: { businessName: true, fullName: true },
    });

    if (dto.boothId) {
      const booth = await this.prisma.booth.findUnique({
        where: { id: dto.boothId },
      });
      if (!booth || booth.eventId !== dto.eventId) {
        throw new NotFoundException('Booth not found for this event');
      }
      if (booth.isAssigned) {
        throw new BadRequestException('Booth is already assigned');
      }
    }

    const existingApp = await this.prisma.vendorApplication.findFirst({
      where: {
        eventId: dto.eventId,
        vendorId,
        status: {
          in: [
            VendorAppStatus.SUBMITTED,
            VendorAppStatus.UNDER_REVIEW,
            VendorAppStatus.APPROVED,
            VendorAppStatus.BOOTH_ASSIGNED,
          ],
        },
      },
    });
    if (existingApp) {
      throw new BadRequestException(
        'You already have an active vendor application for this event',
      );
    }

    const application = await this.prisma.vendorApplication.create({
      data: {
        eventId: dto.eventId,
        vendorId,
        businessName:
          dto.businessName?.trim() ||
          vendorUser?.businessName ||
          vendorUser?.fullName ||
          'Vendor Business',
        category: dto.category?.trim() || 'Exhibitor',
        boothRequirements: dto.boothRequirements?.trim() || null,
        status: VendorAppStatus.SUBMITTED,
      },
      include: {
        event: { select: { id: true, title: true, startDatetime: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: vendorId,
        action: 'VENDOR_APPLICATION_SUBMITTED',
        targetType: 'VendorApplication',
        targetId: application.id,
        metadata: { eventId: dto.eventId, boothId: dto.boothId },
      },
    });

    return application;
  }

  async getMyApplications(vendorId: string) {
    const [applications, assignedBooths] = await Promise.all([
      this.prisma.vendorApplication.findMany({
        where: { vendorId },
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
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.booth.findMany({
        where: { vendorId, isAssigned: true },
        include: {
          event: {
            select: {
              id: true,
              title: true,
              startDatetime: true,
              venueName: true,
            },
          },
        },
      }),
    ]);

    return {
      stats: {
        totalApplications: applications.length,
        approvedCount: applications.filter(
          (a) =>
            a.status === VendorAppStatus.APPROVED ||
            a.status === VendorAppStatus.BOOTH_ASSIGNED,
        ).length,
        activeBooths: assignedBooths.length,
        pendingCount: applications.filter(
          (a) =>
            a.status === VendorAppStatus.SUBMITTED ||
            a.status === VendorAppStatus.UNDER_REVIEW,
        ).length,
      },
      applications,
      assignedBooths: assignedBooths.map((b) => ({
        ...b,
        rentalFee: Number(b.rentalFee),
      })),
    };
  }

  async getOrganizerApplications(
    actorId: string,
    actorRole: Role,
    eventId?: string,
  ) {
    const where: Prisma.VendorApplicationWhereInput = {};
    if (actorRole !== Role.SUPER_ADMIN) {
      where.event = { organizerId: actorId };
    }
    if (eventId) {
      where.eventId = eventId;
    }

    return this.prisma.vendorApplication.findMany({
      where,
      include: {
        event: { select: { id: true, title: true } },
        vendor: {
          select: { id: true, fullName: true, email: true, businessName: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async processApplication(
    applicationId: string,
    actorId: string,
    actorRole: Role,
    action: 'APPROVED' | 'REJECTED' | 'WAITLISTED',
    boothId?: string,
  ) {
    const app = await this.prisma.vendorApplication.findUnique({
      where: { id: applicationId },
      include: { event: true },
    });
    if (!app) throw new NotFoundException('Application not found');

    if (actorRole !== Role.SUPER_ADMIN && app.event.organizerId !== actorId) {
      throw new ForbiddenException(
        'You can only review vendor applications for your own events',
      );
    }

    let nextStatus: VendorAppStatus = VendorAppStatus[action];

    if (action === 'APPROVED' && boothId) {
      const booth = await this.prisma.booth.findUnique({
        where: { id: boothId },
      });
      if (!booth || booth.eventId !== app.eventId) {
        throw new BadRequestException('Invalid booth for this event');
      }
      if (booth.isAssigned && booth.vendorId !== app.vendorId) {
        throw new BadRequestException(
          'Booth is already assigned to another vendor',
        );
      }

      await this.prisma.booth.update({
        where: { id: boothId },
        data: { isAssigned: true, vendorId: app.vendorId },
      });
      nextStatus = VendorAppStatus.BOOTH_ASSIGNED;
    }

    const updated = await this.prisma.vendorApplication.update({
      where: { id: applicationId },
      data: { status: nextStatus },
    });

    await this.notificationService.sendVendorApplicationStatus(
      app.vendorId,
      app.event.title,
      nextStatus,
    );

    await this.prisma.auditLog.create({
      data: {
        userId: actorId,
        action: 'VENDOR_APPLICATION_PROCESSED',
        targetType: 'VendorApplication',
        targetId: applicationId,
        metadata: { status: nextStatus, boothId },
      },
    });

    return updated;
  }

  async createBooth(actorId: string, actorRole: Role, dto: CreateBoothDto) {
    const event = await this.prisma.event.findUnique({
      where: { id: dto.eventId },
    });
    if (!event) throw new NotFoundException('Event not found');
    if (actorRole !== Role.SUPER_ADMIN && event.organizerId !== actorId) {
      throw new ForbiddenException(
        'You can only add booths to your own events',
      );
    }

    const booth = await this.prisma.booth.create({
      data: {
        eventId: dto.eventId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        rentalFee: dto.rentalFee ?? 0,
      },
    });

    return { ...booth, rentalFee: Number(booth.rentalFee) };
  }

  async getOrganizerBooths(actorId: string, actorRole: Role, eventId?: string) {
    const where: Prisma.BoothWhereInput = {};
    if (actorRole !== Role.SUPER_ADMIN) {
      where.event = { organizerId: actorId };
    }
    if (eventId) {
      where.eventId = eventId;
    }

    const booths = await this.prisma.booth.findMany({
      where,
      include: {
        event: { select: { id: true, title: true } },
        vendor: {
          select: { id: true, fullName: true, businessName: true, email: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return booths.map((b) => ({
      ...b,
      rentalFee: Number(b.rentalFee),
    }));
  }

  async getVenueMapBooths(eventId: string) {
    const booths = await this.prisma.booth.findMany({
      where: { eventId },
      include: {
        vendor: {
          select: { businessName: true, fullName: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return booths.map((b) => ({
      ...b,
      rentalFee: Number(b.rentalFee),
    }));
  }

  async getBoothById(boothId: string) {
    const booth = await this.prisma.booth.findUnique({
      where: { id: boothId },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            venueName: true,
            startDatetime: true,
            endDatetime: true,
            organizer: {
              select: { fullName: true, businessName: true, isVerified: true },
            },
          },
        },
        vendor: {
          select: {
            id: true,
            fullName: true,
            businessName: true,
            email: true,
            isVerified: true,
          },
        },
      },
    });

    if (!booth) {
      throw new NotFoundException('Booth not found');
    }

    return {
      ...booth,
      rentalFee: Number(booth.rentalFee),
    };
  }

  async collectLead(vendorId: string, scannedAttendeeId: string) {
    const attendee = await this.prisma.user.findUnique({
      where: { id: scannedAttendeeId },
      select: { id: true, fullName: true, email: true, phone: true },
    });

    if (!attendee) {
      throw new NotFoundException('Invalid QR code / Attendee not found');
    }

    await this.prisma.auditLog.create({
      data: {
        userId: vendorId,
        action: 'VENDOR_LEAD_COLLECTED',
        targetType: 'User',
        targetId: attendee.id,
        metadata: { attendeeEmail: attendee.email },
      },
    });

    return {
      message: 'Lead collected successfully',
      lead: attendee,
    };
  }
}
