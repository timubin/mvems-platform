import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { EventService } from './event.service';
import { PrismaService } from '../prisma.service';

describe('EventService', () => {
  let service: EventService;

  const mockPrisma = {
    event: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<EventService>(EventService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should forbid an Organizer from updating another Organizer event', async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: 'evt-1',
      organizerId: 'owner-1',
    });

    await expect(
      service.updateEvent('evt-1', 'other-org', Role.ORGANIZER, {
        title: 'Hijacked',
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});
