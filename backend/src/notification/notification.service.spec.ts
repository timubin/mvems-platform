import { Test, TestingModule } from '@nestjs/testing';
import { NotificationService } from './notification.service';
import { PrismaService } from '../prisma.service';
import { EmailService } from '../email/email.service';

describe('NotificationService', () => {
  let service: NotificationService;

  const mockPrisma = {
    order: { findUnique: jest.fn(), findMany: jest.fn() },
    user: { findUnique: jest.fn() },
    event: { findUnique: jest.fn() },
    auditLog: { create: jest.fn(), findMany: jest.fn() },
  };

  const mockEmailService = {
    sendEmail: jest.fn().mockResolvedValue(true),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EmailService, useValue: mockEmailService },
      ],
    }).compile();

    service = module.get<NotificationService>(NotificationService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
