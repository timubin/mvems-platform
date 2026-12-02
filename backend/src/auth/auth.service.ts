import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  Optional,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis.service';
import { EmailService } from '../email/email.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomUUID, randomBytes, createHash } from 'crypto';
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
  private readonly logger = new Logger('AuthService');
  private readonly memoryTokenStore = new Map<
    string,
    { value: unknown; expiresAt: number }
  >();

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private redis: RedisService,
    @Optional() private emailService?: EmailService,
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

  private async setEphemeralToken(
    key: string,
    value: unknown,
    ttlSeconds: number,
  ) {
    if (this.redis.isAvailable?.()) {
      await this.redis.set(key, value, ttlSeconds);
      return;
    }
    this.memoryTokenStore.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  private async getEphemeralToken<T>(key: string): Promise<T | null> {
    if (this.redis.isAvailable?.()) {
      return this.redis.get<T>(key);
    }
    const entry = this.memoryTokenStore.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.memoryTokenStore.delete(key);
      return null;
    }
    return entry.value as T;
  }

  private async delEphemeralToken(key: string) {
    if (this.redis.isAvailable?.()) {
      await this.redis.del(key);
      return;
    }
    this.memoryTokenStore.delete(key);
  }

  async forgotPassword(email: string, frontendOrigin?: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (user && user.isActive) {
      const rawToken = randomBytes(32).toString('hex');
      const tokenHash = createHash('sha256').update(rawToken).digest('hex');

      await this.setEphemeralToken(
        `auth:pwd_reset:${tokenHash}`,
        { userId: user.id, email: user.email },
        15 * 60,
      );

      const baseUrl =
        process.env.FRONTEND_URL || frontendOrigin || 'http://localhost:3000';
      const resetUrl = `${baseUrl.replace(/\/+$/, '')}/reset-password?token=${rawToken}`;

      const emailSent = await this.emailService?.sendEmail(
        user.email,
        'Reset Your MVEMS Password',
        'password_reset',
        { resetUrl },
      );

      if (!emailSent) {
        this.logger.log(
          `Password reset requested for ${user.email}. Reset URL: ${resetUrl}`,
        );
      }

      await this.prisma.auditLog.create({
        data: {
          userId: user.id,
          action: 'AUTH_PASSWORD_RESET_REQUESTED',
          targetType: 'User',
          targetId: user.id,
        },
      });
    }

    return {
      message:
        'If an account exists for that email, a password reset link has been sent.',
    };
  }

  async resetPassword(token: string, newPassword: string) {
    const tokenHash = createHash('sha256').update(token.trim()).digest('hex');
    const cacheKey = `auth:pwd_reset:${tokenHash}`;
    const record = await this.getEphemeralToken<{
      userId: string;
      email: string;
    }>(cacheKey);

    if (!record?.userId) {
      throw new BadRequestException(
        'Invalid or expired password reset link. Please request a new one.',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: record.userId },
    });

    if (!user || !user.isActive) {
      throw new BadRequestException('User account is unavailable');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    await this.delEphemeralToken(cacheKey);
    await this.redis.del(`auth:lockout:${user.email}`);
    await this.redis.del(`auth:attempts:${user.email}`);

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'AUTH_PASSWORD_RESET_COMPLETED',
        targetType: 'User',
        targetId: user.id,
      },
    });

    return {
      message: 'Password updated successfully. You can now sign in.',
    };
  }

  getOAuthProviders() {
    return {
      google: Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
      ),
      github: Boolean(
        process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET,
      ),
    };
  }

  async createOAuthAuthorizeUrl(
    provider: 'google' | 'github',
    callbackUrl: string,
    frontendOrigin: string,
  ): Promise<string> {
    const providers = this.getOAuthProviders();
    if (!providers[provider]) {
      const envHint =
        provider === 'google'
          ? 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET'
          : 'GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET';
      throw new BadRequestException(
        `${provider.toUpperCase()} OAuth is not configured on this server (${envHint}).`,
      );
    }

    const state = randomBytes(24).toString('hex');
    await this.setEphemeralToken(
      `auth:oauth_state:${state}`,
      { provider, callbackUrl, frontendOrigin },
      600,
    );

    if (provider === 'google') {
      const params = new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        redirect_uri: callbackUrl,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        prompt: 'select_account',
      });
      return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    }

    const params = new URLSearchParams({
      client_id: process.env.GITHUB_CLIENT_ID!,
      redirect_uri: callbackUrl,
      scope: 'read:user user:email',
      state,
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  async handleOAuthCallback(
    provider: 'google' | 'github',
    code: string,
    state: string,
  ): Promise<string> {
    const stateKey = `auth:oauth_state:${state}`;
    const saved = await this.getEphemeralToken<{
      provider: string;
      callbackUrl: string;
      frontendOrigin: string;
    }>(stateKey);

    if (!saved || saved.provider !== provider) {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
    await this.delEphemeralToken(stateKey);

    let email = '';
    let fullName = '';
    let avatarUrl: string | null = null;

    if (provider === 'google') {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: process.env.GOOGLE_CLIENT_ID!,
          client_secret: process.env.GOOGLE_CLIENT_SECRET!,
          redirect_uri: saved.callbackUrl,
          grant_type: 'authorization_code',
        }),
      });
      const tokenJson = (await tokenRes.json()) as {
        access_token?: string;
        error_description?: string;
      };
      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new UnauthorizedException(
          tokenJson.error_description || 'Google OAuth token exchange failed',
        );
      }

      const profileRes = await fetch(
        'https://www.googleapis.com/oauth2/v2/userinfo',
        {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        },
      );
      const profile = (await profileRes.json()) as {
        email?: string;
        name?: string;
        picture?: string;
      };
      email = profile.email || '';
      fullName = profile.name || email.split('@')[0];
      avatarUrl = profile.picture || null;
    } else {
      const tokenRes = await fetch(
        'https://github.com/login/oauth/access_token',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            client_id: process.env.GITHUB_CLIENT_ID!,
            client_secret: process.env.GITHUB_CLIENT_SECRET!,
            code,
            redirect_uri: saved.callbackUrl,
          }),
        },
      );
      const tokenJson = (await tokenRes.json()) as {
        access_token?: string;
        error_description?: string;
      };
      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new UnauthorizedException(
          tokenJson.error_description || 'GitHub OAuth token exchange failed',
        );
      }

      const ghHeaders = {
        Authorization: `Bearer ${tokenJson.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'MVEMS-Platform',
      };
      const userRes = await fetch('https://api.github.com/user', {
        headers: ghHeaders,
      });
      const ghUser = (await userRes.json()) as {
        email?: string | null;
        name?: string | null;
        login?: string;
        avatar_url?: string | null;
      };

      email = ghUser.email || '';
      if (!email) {
        const emailsRes = await fetch('https://api.github.com/user/emails', {
          headers: ghHeaders,
        });
        if (emailsRes.ok) {
          const emails = (await emailsRes.json()) as {
            email: string;
            primary: boolean;
            verified: boolean;
          }[];
          const primary =
            emails.find((e) => e.primary && e.verified) ||
            emails.find((e) => e.verified) ||
            emails[0];
          email = primary?.email || '';
        }
      }
      fullName = ghUser.name || ghUser.login || email.split('@')[0];
      avatarUrl = ghUser.avatar_url || null;
    }

    if (!email) {
      throw new UnauthorizedException(
        `No verified email address returned by ${provider}`,
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    let user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      const placeholderHash = await bcrypt.hash(
        randomBytes(32).toString('hex'),
        12,
      );
      user = await this.prisma.user.create({
        data: {
          email: normalizedEmail,
          passwordHash: placeholderHash,
          fullName: fullName.trim() || normalizedEmail.split('@')[0],
          role: Role.ATTENDEE,
          isVerified: true,
          isActive: true,
          avatarUrl,
        },
      });
    } else if (!user.isActive) {
      throw new ForbiddenException('Account is disabled');
    }

    const exchangeCode = randomBytes(24).toString('hex');
    await this.setEphemeralToken(
      `auth:oauth_exchange:${exchangeCode}`,
      { userId: user.id },
      120,
    );

    const baseFrontend = saved.frontendOrigin.replace(/\/+$/, '');
    return `${baseFrontend}/oauth/callback?code=${exchangeCode}`;
  }

  async exchangeOAuthCode(code: string) {
    const key = `auth:oauth_exchange:${code.trim()}`;
    const record = await this.getEphemeralToken<{ userId: string }>(key);
    if (!record?.userId) {
      throw new UnauthorizedException('Invalid or expired OAuth login code');
    }
    await this.delEphemeralToken(key);

    const user = await this.prisma.user.findUnique({
      where: { id: record.userId },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account unavailable');
    }

    return this.login(this.toSafeUser(user));
  }
}
