import { Test, TestingModule } from '@nestjs/testing';
import { TicketService } from './ticket.service';
import { PrismaService } from '../prisma.service';
import { EventsGateway } from '../realtime/events.gateway';

describe('TicketService', () => {
  let service: TicketService;

  const mockPrisma = {
    event: { findUnique: jest.fn() },
    eventStaff: { findUnique: jest.fn() },
    ticketTier: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    coupon: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn() },
    order: { count: jest.fn() },
    issuedTicket: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      createMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    user: { findUnique: jest.fn() },
    auditLog: { create: jest.fn() },
  };

  const mockEventsGateway = {
    emitCheckInUpdate: jest.fn(),
    emitDashboardUpdate: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TicketService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EventsGateway, useValue: mockEventsGateway },
      ],
    }).compile();

    service = module.get<TicketService>(TicketService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
