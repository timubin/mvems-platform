import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { UpdateProfileDto } from './dto/users.dto';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  avatarUrl: true,
  role: true,
  isVerified: true,
  isActive: true,
  businessName: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: SAFE_USER_SELECT,
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.fullName !== undefined && { fullName: dto.fullName.trim() }),
        ...(dto.phone !== undefined && { phone: dto.phone.trim() }),
        ...(dto.avatarUrl !== undefined && { avatarUrl: dto.avatarUrl.trim() }),
        ...(dto.businessName !== undefined && {
          businessName: dto.businessName.trim(),
        }),
        ...(dto.taxId !== undefined && { taxId: dto.taxId.trim() }),
      },
      select: SAFE_USER_SELECT,
    });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'USER_PROFILE_UPDATED',
        targetType: 'User',
        targetId: userId,
      },
    });

    return user;
  }

  async adminListUsers(page = 1, limit = 20, search?: string, role?: Role) {
    const skip = (page - 1) * limit;
    const where: Prisma.UserWhereInput = {};

    if (role) {
      where.role = role;
    }

    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { email: { contains: q, mode: 'insensitive' } },
        { fullName: { contains: q, mode: 'insensitive' } },
        { businessName: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        select: SAFE_USER_SELECT,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: users,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async adminUpdateRole(adminId: string, targetUserId: string, role: Role) {
    if (adminId === targetUserId && role !== Role.SUPER_ADMIN) {
      throw new BadRequestException(
        'Super Admin cannot downgrade their own role',
      );
    }

    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!existing) throw new NotFoundException('User not found');

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { role },
      select: SAFE_USER_SELECT,
    });

    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_ROLE_CHANGED',
        targetType: 'User',
        targetId: targetUserId,
        metadata: { previousRole: existing.role, newRole: role },
      },
    });

    return updated;
  }

  async adminUpdateStatus(
    adminId: string,
    targetUserId: string,
    isActive: boolean,
  ) {
    if (adminId === targetUserId && !isActive) {
      throw new BadRequestException('Cannot suspend your own account');
    }

    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!existing) throw new NotFoundException('User not found');

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { isActive },
      select: SAFE_USER_SELECT,
    });

    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: isActive ? 'ADMIN_USER_ACTIVATED' : 'ADMIN_USER_SUSPENDED',
        targetType: 'User',
        targetId: targetUserId,
      },
    });

    return updated;
  }

  async adminVerifyUser(
    adminId: string,
    targetUserId: string,
    isVerified: boolean,
  ) {
    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!existing) throw new NotFoundException('User not found');

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { isVerified },
      select: SAFE_USER_SELECT,
    });

    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: isVerified ? 'ADMIN_USER_VERIFIED' : 'ADMIN_USER_UNVERIFIED',
        targetType: 'User',
        targetId: targetUserId,
      },
    });

    return updated;
  }

  async assignStaffToEvent(
    actorId: string,
    actorRole: Role,
    eventId: string,
    staffEmail: string,
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Event not found');

    if (actorRole !== Role.SUPER_ADMIN && event.organizerId !== actorId) {
      throw new ForbiddenException(
        'You can only assign staff to your own events',
      );
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { email: staffEmail.trim().toLowerCase() },
    });
    if (!targetUser) {
      throw new NotFoundException(
        `No user found with email ${staffEmail}. They must register an account first.`,
      );
    }

    if (targetUser.role === Role.SUPER_ADMIN) {
      throw new BadRequestException('Cannot assign Super Admin as event staff');
    }

    if (targetUser.role === Role.ATTENDEE) {
      await this.prisma.user.update({
        where: { id: targetUser.id },
        data: { role: Role.STAFF },
      });
    }

    const assignment = await this.prisma.eventStaff.upsert({
      where: {
        eventId_userId: { eventId, userId: targetUser.id },
      },
      update: {
        permissions: { canCheckIn: true },
      },
      create: {
        eventId,
        userId: targetUser.id,
        permissions: { canCheckIn: true },
      },
      include: {
        user: { select: SAFE_USER_SELECT },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: actorId,
        action: 'EVENT_STAFF_ASSIGNED',
        targetType: 'Event',
        targetId: eventId,
        metadata: { staffUserId: targetUser.id, email: targetUser.email },
      },
    });

    return assignment;
  }

  async listEventStaff(actorId: string, actorRole: Role, eventId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Event not found');

    if (actorRole !== Role.SUPER_ADMIN && event.organizerId !== actorId) {
      throw new ForbiddenException(
        'You can only view staff for your own events',
      );
    }

    return this.prisma.eventStaff.findMany({
      where: { eventId },
      include: {
        user: { select: SAFE_USER_SELECT },
      },
      orderBy: { assignedAt: 'desc' },
    });
  }

  async removeStaffFromEvent(
    actorId: string,
    actorRole: Role,
    eventId: string,
    staffUserId: string,
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Event not found');

    if (actorRole !== Role.SUPER_ADMIN && event.organizerId !== actorId) {
      throw new ForbiddenException(
        'You can only remove staff from your own events',
      );
    }

    await this.prisma.eventStaff.delete({
      where: {
        eventId_userId: { eventId, userId: staffUserId },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: actorId,
        action: 'EVENT_STAFF_REMOVED',
        targetType: 'Event',
        targetId: eventId,
        metadata: { staffUserId },
      },
    });

    return { message: 'Staff member removed from event' };
  }

  async getStaffAssignedEvents(staffUserId: string) {
    const assignments = await this.prisma.eventStaff.findMany({
      where: { userId: staffUserId },
      include: {
        event: {
          include: {
            organizer: {
              select: { fullName: true, businessName: true },
            },
            _count: {
              select: { orders: true, sessions: true },
            },
          },
        },
      },
      orderBy: { assignedAt: 'desc' },
    });

    return assignments.map((a) => ({
      assignmentId: a.id,
      permissions: a.permissions,
      assignedAt: a.assignedAt,
      event: a.event,
    }));
  }

  async getAuditLogs(limit = 50) {
    return this.prisma.auditLog.findMany({
      take: limit,
      include: {
        user: {
          select: { id: true, email: true, fullName: true, role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw new BadRequestException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'USER_PASSWORD_CHANGED',
        targetType: 'User',
        targetId: userId,
      },
    });

    return { message: 'Password updated successfully' };
  }
}
