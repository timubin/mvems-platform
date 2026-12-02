import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis.service';

describe('AuthService', () => {
  let service: AuthService;

  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  const mockJwt = {
    sign: jest.fn().mockReturnValue('mock-jwt-token'),
    verify: jest.fn(),
  };

  const mockRedis = {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(undefined),
    del: jest.fn().mockResolvedValue(undefined),
    exists: jest.fn().mockResolvedValue(false),
    incrWithTtl: jest.fn().mockResolvedValue(1),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    process.env.JWT_SECRET = 'test-secret';

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwt },
        { provide: RedisService, useValue: mockRedis },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should reject self-registration as SUPER_ADMIN or STAFF', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.register({
        email: 'hacker@test.com',
        password: 'Password123!',
        fullName: 'Test User',
        role: Role.SUPER_ADMIN,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.register({
        email: 'staff@test.com',
        password: 'Password123!',
        fullName: 'Test Staff',
        role: Role.STAFF,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should throw ConflictException if email already exists', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'a@b.com',
    });

    await expect(
      service.register({
        email: 'a@b.com',
        password: 'Password123!',
        fullName: 'User',
        role: Role.ATTENDEE,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('should register valid ATTENDEE user and log audit entry', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({
      id: 'user-1',
      email: 'new@test.com',
      fullName: 'New User',
      role: Role.ATTENDEE,
      isVerified: true,
      isActive: true,
      phone: null,
      avatarUrl: null,
      businessName: null,
    });

    const result = await service.register({
      email: 'new@test.com',
      password: 'Password123!',
      fullName: 'New User',
      role: Role.ATTENDEE,
    });

    expect(result.userId).toBe('user-1');
    expect(result.user.role).toBe(Role.ATTENDEE);
    expect(mockPrisma.auditLog.create).toHaveBeenCalled();
  });

  it('should generate password reset token and return generic safe response', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-2',
      email: 'reset@test.com',
      isActive: true,
    });

    const result = await service.forgotPassword('reset@test.com');
    expect(result.message).toContain('password reset link');
    expect(mockPrisma.auditLog.create).toHaveBeenCalled();
  });

  it('should report OAuth provider configuration flags cleanly', () => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GITHUB_CLIENT_ID;
    const providers = service.getOAuthProviders();
    expect(providers).toEqual({ google: false, github: false });
  });
});
