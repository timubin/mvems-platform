import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { OrderService } from './order.service';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis.service';
import { EventsGateway } from '../realtime/events.gateway';
import { TicketService } from '../ticket/ticket.service';
import { PaymentService } from '../payment/payment.service';
import { EmailService } from '../email/email.service';

describe('OrderService', () => {
  let service: OrderService;

  const mockEventFindUnique = jest.fn();

  const mockPrisma = {
    event: { findUnique: mockEventFindUnique },
    ticketTier: { findUnique: jest.fn(), updateMany: jest.fn() },
    order: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    seat: { findMany: jest.fn(), updateMany: jest.fn() },
    coupon: { update: jest.fn() },
    $transaction: jest.fn(),
  };
  mockPrisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) =>
    fn(mockPrisma),
  );

  const mockRedis = {
    get: jest.fn().mockResolvedValue(null),
    del: jest.fn().mockResolvedValue(undefined),
  };

  const mockEventsGateway = {
    emitSeatBooked: jest.fn(),
    emitSeatReleased: jest.fn(),
    emitTicketCountUpdate: jest.fn(),
    emitOrderStatus: jest.fn(),
    emitDashboardUpdate: jest.fn(),
  };

  const mockTicketService = {
    validateCoupon: jest.fn(),
    issueTicketsForOrder: jest.fn().mockResolvedValue([]),
  };

  const mockPaymentService = {
    processGatewayRefund: jest.fn(),
  };

  const mockEmailService = {
    sendEmail: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrderService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: mockRedis },
        { provide: EventsGateway, useValue: mockEventsGateway },
        { provide: TicketService, useValue: mockTicketService },
        { provide: PaymentService, useValue: mockPaymentService },
        { provide: EmailService, useValue: mockEmailService },
      ],
    }).compile();

    service = module.get<OrderService>(OrderService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should reject orders for unpublished events', async () => {
    mockEventFindUnique.mockResolvedValue({
      id: 'ev-1',
      status: 'DRAFT',
    });

    await expect(
      service.createOrder('user-1', {
        eventId: 'ev-1',
        items: [{ tierId: 'tier-1', quantity: 1 }],
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
