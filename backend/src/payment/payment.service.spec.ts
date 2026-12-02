import { Test, TestingModule } from '@nestjs/testing';
import { PaymentService } from './payment.service';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis.service';
import { EventsGateway } from '../realtime/events.gateway';
import { TicketService } from '../ticket/ticket.service';
import { EmailService } from '../email/email.service';

describe('PaymentService', () => {
  let service: PaymentService;

  const mockPrisma = {
    order: { findUnique: jest.fn(), update: jest.fn() },
    paymentTransaction: {
      upsert: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    ticketTier: { update: jest.fn() },
    coupon: { update: jest.fn() },
    seat: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn() },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(),
  };

  const mockRedis = {
    setNx: jest.fn().mockResolvedValue(true),
    del: jest.fn().mockResolvedValue(undefined),
  };

  const mockEventsGateway = {
    emitSeatBooked: jest.fn(),
    emitTicketCountUpdate: jest.fn(),
    emitOrderStatus: jest.fn(),
    emitDashboardUpdate: jest.fn(),
  };

  const mockTicketService = {
    issueTicketsForOrder: jest.fn().mockResolvedValue([]),
  };

  const mockEmailService = {
    sendEmail: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: mockRedis },
        { provide: EventsGateway, useValue: mockEventsGateway },
        { provide: TicketService, useValue: mockTicketService },
        { provide: EmailService, useValue: mockEmailService },
      ],
    }).compile();

    service = module.get<PaymentService>(PaymentService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should report gateway configuration status accurately', () => {
    const status = service.getGatewayStatus();
    expect(typeof status.stripeEnabled).toBe('boolean');
    expect(typeof status.sslcommerzEnabled).toBe('boolean');
  });
});
