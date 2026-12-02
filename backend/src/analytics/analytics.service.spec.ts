import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AnalyticsService } from './analytics.service';
import { PrismaService } from '../prisma.service';

describe('AnalyticsService', () => {
  let service: AnalyticsService;

  const mockPrisma = {
    event: { findUnique: jest.fn() },
    order: { count: jest.fn(), aggregate: jest.fn(), findMany: jest.fn() },
    orderItem: { aggregate: jest.fn() },
    booth: { count: jest.fn() },
    user: { count: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should forbid Organizer from reading analytics of another Organizer event', async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: 'evt-1',
      organizerId: 'org-owner',
    });

    await expect(
      service.getEventDashboardMetrics('evt-1', 'org-other', Role.ORGANIZER),
    ).rejects.toThrow(ForbiddenException);
  });
});
