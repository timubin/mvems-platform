import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis.service';
import { EventsGateway } from '../realtime/events.gateway';
import { Role, SeatStatus } from '@prisma/client';
import { GenerateSeatMapDto } from './dto/seat.dto';

const SEAT_LOCK_TTL_SECONDS = 300; // 5 minutes per documentation

@Injectable()
export class SeatService {
  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private eventsGateway: EventsGateway,
  ) {}

  private lockKey(eventId: string, seatId: string): string {
    return `seat:${eventId}:${seatId}`;
  }

  async generateEventSeats(
    actorId: string,
    actorRole: Role,
    dto: GenerateSeatMapDto,
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: dto.eventId },
    });
    if (!event) throw new NotFoundException('Event not found');

    if (actorRole !== Role.SUPER_ADMIN && event.organizerId !== actorId) {
      throw new ForbiddenException(
        'You can only configure seat maps for your own events',
      );
    }

    const section = dto.section?.trim() || 'Main';
    const data: {
      eventId: string;
      tierId?: string;
      section: string;
      row: string;
      number: string;
      status: SeatStatus;
      isAccessible: boolean;
      xCoordinate: number;
      yCoordinate: number;
    }[] = [];

    dto.rows.forEach((rowLabel, rIdx) => {
      for (let s = 1; s <= dto.seatsPerRow; s++) {
        data.push({
          eventId: dto.eventId,
          tierId: dto.tierId,
          section,
          row: rowLabel.trim(),
          number: `${rowLabel.trim()}-${s}`,
          status: SeatStatus.AVAILABLE,
          isAccessible: !!dto.markFirstAccessible && s === 1,
          xCoordinate: s * 48,
          yCoordinate: (rIdx + 1) * 48,
        });
      }
    });

    await this.prisma.seat.createMany({ data });
    return this.getEventSeats(dto.eventId, actorId);
  }

  async getEventSeats(eventId: string, requesterId?: string) {
    const seats = await this.prisma.seat.findMany({
      where: { eventId },
      include: {
        ticketTier: { select: { id: true, name: true, price: true } },
      },
      orderBy: [{ section: 'asc' }, { row: 'asc' }, { xCoordinate: 'asc' }],
    });

    if (seats.length === 0) return [];

    const keys = seats.map((s) => this.lockKey(eventId, s.id));
    const lockOwners = await this.redis.mget(keys);

    return seats.map((seat, idx) => {
      const lockOwner = lockOwners[idx];
      let effectiveStatus: SeatStatus = seat.status;
      if (seat.status === SeatStatus.AVAILABLE && lockOwner) {
        effectiveStatus = SeatStatus.LOCKED;
      }

      return {
        id: seat.id,
        eventId: seat.eventId,
        tierId: seat.tierId,
        section: seat.section,
        row: seat.row,
        number: seat.number,
        status: effectiveStatus,
        isAccessible: seat.isAccessible,
        xCoordinate: seat.xCoordinate,
        yCoordinate: seat.yCoordinate,
        lockedByMe: !!requesterId && lockOwner === requesterId,
        ticketTier: seat.ticketTier
          ? {
              ...seat.ticketTier,
              price: Number(seat.ticketTier.price),
            }
          : null,
      };
    });
  }

  async lockSeat(eventId: string, seatId: string, userId: string) {
    const seat = await this.prisma.seat.findUnique({ where: { id: seatId } });
    if (!seat || seat.eventId !== eventId) {
      throw new NotFoundException('Seat not found for this event');
    }

    if (
      seat.status === SeatStatus.BOOKED ||
      seat.status === SeatStatus.RESERVED
    ) {
      throw new ConflictException(`Seat ${seat.number} is no longer available`);
    }

    const key = this.lockKey(eventId, seatId);
    const currentHolder = await this.redis.get<string>(key);

    if (currentHolder && currentHolder !== userId) {
      throw new ConflictException(
        `Seat ${seat.number} is currently locked by another user`,
      );
    }

    if (currentHolder === userId) {
      // Refresh 5-minute TTL for the same holder
      await this.redis.set(key, userId, SEAT_LOCK_TTL_SECONDS);
      return {
        seatId,
        status: 'LOCKED',
        expiresInSeconds: SEAT_LOCK_TTL_SECONDS,
      };
    }

    const acquired = await this.redis.setNx(key, userId, SEAT_LOCK_TTL_SECONDS);
    if (!acquired) {
      throw new ConflictException(
        `Seat ${seat.number} was just selected by another user`,
      );
    }

    this.eventsGateway.emitSeatLocked(eventId, seatId, userId);

    return {
      seatId,
      status: 'LOCKED',
      expiresInSeconds: SEAT_LOCK_TTL_SECONDS,
    };
  }

  async releaseSeatLock(
    eventId: string,
    seatId: string,
    userId: string,
    actorRole?: Role,
  ) {
    const seat = await this.prisma.seat.findUnique({ where: { id: seatId } });
    if (!seat || seat.eventId !== eventId) {
      throw new NotFoundException('Seat not found');
    }

    const key = this.lockKey(eventId, seatId);
    const currentHolder = await this.redis.get<string>(key);

    if (
      currentHolder &&
      currentHolder !== userId &&
      actorRole !== Role.SUPER_ADMIN &&
      actorRole !== Role.ORGANIZER
    ) {
      throw new ForbiddenException('You can only release your own seat lock');
    }

    await this.redis.del(key);
    this.eventsGateway.emitSeatReleased(eventId, seatId);

    return { seatId, status: 'AVAILABLE' };
  }

  async toggleReservedSeats(
    actorId: string,
    actorRole: Role,
    eventId: string,
    seatIds: string[],
    reserve: boolean,
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Event not found');
    if (actorRole !== Role.SUPER_ADMIN && event.organizerId !== actorId) {
      throw new ForbiddenException('Not authorized for this event');
    }

    const targetStatus = reserve ? SeatStatus.RESERVED : SeatStatus.AVAILABLE;
    const result = await this.prisma.seat.updateMany({
      where: {
        id: { in: seatIds },
        eventId,
        status: { not: SeatStatus.BOOKED },
      },
      data: { status: targetStatus },
    });

    if (result.count === 0) {
      throw new BadRequestException('No eligible seats updated');
    }

    for (const sid of seatIds) {
      await this.redis.del(this.lockKey(eventId, sid));
      if (!reserve) {
        this.eventsGateway.emitSeatReleased(eventId, sid);
      }
    }

    return { updatedCount: result.count, status: targetStatus };
  }
}
