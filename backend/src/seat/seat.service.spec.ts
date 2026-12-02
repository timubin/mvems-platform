import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException } from '@nestjs/common';
import { SeatStatus } from '@prisma/client';
import { SeatService } from './seat.service';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis.service';
import { EventsGateway } from '../realtime/events.gateway';

describe('SeatService', () => {
  let service: SeatService;

  const mockPrisma = {
    event: { findUnique: jest.fn() },
    seat: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      createMany: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  const mockRedis = {
    get: jest.fn(),
    set: jest.fn(),
    setNx: jest.fn(),
    del: jest.fn(),
    mget: jest.fn(),
  };

  const mockEventsGateway = {
    emitSeatLocked: jest.fn(),
    emitSeatReleased: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SeatService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: mockRedis },
        { provide: EventsGateway, useValue: mockEventsGateway },
      ],
    }).compile();

    service = module.get<SeatService>(SeatService);
  });

  it('should lock an available seat atomically via Redis SETNX and broadcast seat:locked', async () => {
    mockPrisma.seat.findUnique.mockResolvedValue({
      id: 'seat-1',
      eventId: 'evt-1',
      number: 'A-1',
      status: SeatStatus.AVAILABLE,
    });
    mockRedis.get.mockResolvedValue(null);
    mockRedis.setNx.mockResolvedValue(true);

    const res = await service.lockSeat('evt-1', 'seat-1', 'user-1');
    expect(res.status).toBe('LOCKED');
    expect(mockRedis.setNx).toHaveBeenCalledWith(
      'seat:evt-1:seat-1',
      'user-1',
      300,
    );
    expect(mockEventsGateway.emitSeatLocked).toHaveBeenCalledWith(
      'evt-1',
      'seat-1',
      'user-1',
    );
  });

  it('should prevent double-booking when seat is locked by another user', async () => {
    mockPrisma.seat.findUnique.mockResolvedValue({
      id: 'seat-1',
      eventId: 'evt-1',
      number: 'A-1',
      status: SeatStatus.AVAILABLE,
    });
    mockRedis.get.mockResolvedValue('user-other');

    await expect(service.lockSeat('evt-1', 'seat-1', 'user-2')).rejects.toThrow(
      ConflictException,
    );
  });
});
