import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma.service';

describe('UsersService', () => {
  let service: UsersService;

  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    event: {
      findUnique: jest.fn(),
    },
    eventStaff: {
      upsert: jest.fn(),
      findMany: jest.fn(),
      delete: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should prevent Super Admin from downgrading their own role', async () => {
    await expect(
      service.adminUpdateRole('admin-1', 'admin-1', Role.ATTENDEE),
    ).rejects.toThrow(BadRequestException);
  });

  it('should forbid Organizer from assigning staff to another Organizer event', async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: 'evt-1',
      organizerId: 'other-org',
    });

    await expect(
      service.assignStaffToEvent(
        'org-1',
        Role.ORGANIZER,
        'evt-1',
        'staff@mvems.com',
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
