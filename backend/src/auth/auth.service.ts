import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { Role } from '@prisma/client';
import { PUBLIC_SIGNUP_ROLES, RegisterDto } from './dto/auth.dto';

export interface SafeUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isVerified: boolean;
  isActive: boolean;
  phone: string | null;
  avatarUrl: string | null;
  businessName: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private redis: RedisService,
  ) {}

  private getRefreshSecret(): string {
    return (
      process.env.JWT_REFRESH_SECRET || `${process.env.JWT_SECRET}-refresh`
    );
  }

  private toSafeUser(user: {
    id: string;
    email: string;
    fullName: string;
    role: Role;
    isVerified: boolean;
    isActive: boolean;
    phone: string | null;
    avatarUrl: string | null;
    businessName: string | null;
  }): SafeUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isVerified: user.isVerified,
      isActive: user.isActive,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      businessName: user.businessName,
    };
  }

  async register(dto: RegisterDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      throw new ConflictException('Email already in use');
    }

    const requestedRole = dto.role || Role.ATTENDEE;
    if (
      !PUBLIC_SIGNUP_ROLES.includes(
        requestedRole as (typeof PUBLIC_SIGNUP_ROLES)[number],
      )
    ) {
      throw new ForbiddenException('Cannot self-register with privileged role');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const user = await this.prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        fullName: dto.fullName.trim(),
        role: requestedRole,
        businessName: dto.businessName?.trim() || null,
        phone: dto.phone?.trim() || null,
        isVerified: requestedRole === Role.ATTENDEE,
        isActive: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'AUTH_REGISTER',
        targetType: 'User',
        targetId: user.id,
        metadata: { role: user.role },
      },
    });

    return {
      message: 'User registered successfully',
      userId: user.id,
      user: this.toSafeUser(user),
    };
  }

  async validateUser(
    email: string,
    password: string,
  ): Promise<SafeUser | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const lockoutKey = `auth:failed:${normalizedEmail}`;

    const failedAttempts = await this.redis.get<number>(lockoutKey);
    if (failedAttempts && failedAttempts >= 5) {
      throw new UnauthorizedException(
        'Account temporarily locked due to too many failed attempts. Try again in 15 minutes.',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      await this.redis.incrWithTtl(lockoutKey, 15 * 60);
      return null;
    }

    if (!user.isActive) {
      throw new ForbiddenException(
        'Your account has been suspended. Please contact support.',
      );
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      await this.redis.incrWithTtl(lockoutKey, 15 * 60);
      await this.prisma.auditLog.create({
        data: {
          userId: user.id,
          action: 'AUTH_LOGIN_FAILED',
          targetType: 'User',
          targetId: user.id,
        },
      });
      return null;
    }

    await this.redis.del(lockoutKey);
    return this.toSafeUser(user);
  }

  async login(user: SafeUser) {
    const accessJti = randomUUID();
    const refreshJti = randomUUID();

    const accessPayload = {
      email: user.email,
      sub: user.id,
      role: user.role,
      jti: accessJti,
    };

    const refreshPayload = {
      sub: user.id,
      jti: refreshJti,
      type: 'refresh',
    };

    const accessToken = this.jwtService.sign(accessPayload, {
      expiresIn: '15m',
    });

    const refreshToken = this.jwtService.sign(refreshPayload, {
      secret: this.getRefreshSecret(),
      expiresIn: '7d',
    });

    await this.redis.set(
      `auth:refresh:${refreshJti}`,
      user.id,
      7 * 24 * 60 * 60,
    );

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'AUTH_LOGIN_SUCCESS',
        targetType: 'User',
        targetId: user.id,
      },
    });

    return {
      message: 'Login successful',
      accessToken,
      refreshToken,
      user,
    };
  }

  async refreshTokens(refreshToken: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    let payload: { sub: string; jti?: string; type?: string };
    try {
      payload = this.jwtService.verify(refreshToken, {
        secret: this.getRefreshSecret(),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.type !== 'refresh' || !payload.jti) {
      throw new UnauthorizedException('Invalid token type');
    }

    const isBlacklisted = await this.redis.exists(
      `auth:blacklist:${payload.jti}`,
    );
    if (isBlacklisted) {
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is unavailable');
    }

    // Rotate refresh token
    await this.redis.del(`auth:refresh:${payload.jti}`);
    await this.redis.set(
      `auth:blacklist:${payload.jti}`,
      'revoked',
      7 * 24 * 60 * 60,
    );

    return this.login(this.toSafeUser(user));
  }

  async logout(userId: string, accessJti?: string, refreshToken?: string) {
    if (accessJti) {
      await this.redis.set(`auth:blacklist:${accessJti}`, 'revoked', 15 * 60);
    }

    if (refreshToken) {
      try {
        const decoded = this.jwtService.verify<{ jti?: string }>(refreshToken, {
          secret: this.getRefreshSecret(),
        });
        if (decoded?.jti) {
          await this.redis.del(`auth:refresh:${decoded.jti}`);
          await this.redis.set(
            `auth:blacklist:${decoded.jti}`,
            'revoked',
            7 * 24 * 60 * 60,
          );
        }
      } catch {
        // Ignore expired/invalid refresh token during logout
      }
    }

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'AUTH_LOGOUT',
        targetType: 'User',
        targetId: userId,
      },
    });

    return { message: 'Logged out successfully' };
  }

  async getProfile(userId: string): Promise<SafeUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User not found or inactive');
    }

    return this.toSafeUser(user);
  }
}
