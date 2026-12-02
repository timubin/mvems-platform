import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  Res,
  Query,
  Param,
  UseGuards,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import {
  ForgotPasswordDto,
  LoginDto,
  OAuthExchangeDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
} from './dto/auth.dto';

interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    email: string;
    role: string;
    jti?: string;
  };
}

function extractCookieValue(
  cookieHeader: string | undefined,
  name: string,
): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return undefined;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private setRefreshCookie(res: Response, refreshToken: string) {
    const isProduction = process.env.NODE_ENV === 'production';
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('register')
  async register(@Body() body: RegisterDto) {
    return this.authService.register(body);
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.authService.validateUser(body.email, body.password);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const result = await this.authService.login(user);
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Body() body: RefreshTokenDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token =
      body?.refreshToken ||
      extractCookieValue(req.headers.cookie, 'refreshToken');

    if (!token) {
      throw new UnauthorizedException('Refresh token not provided');
    }

    const result = await this.authService.refreshTokens(token);
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('logout')
  async logout(
    @Req() req: AuthenticatedRequest,
    @Body() body: RefreshTokenDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken =
      body?.refreshToken ||
      extractCookieValue(req.headers.cookie, 'refreshToken');

    res.clearCookie('refreshToken', { path: '/' });
    return this.authService.logout(req.user.userId, req.user.jti, refreshToken);
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('me')
  async me(@Req() req: AuthenticatedRequest) {
    return this.authService.getProfile(req.user.userId);
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('forgot-password')
  async forgotPassword(@Req() req: Request, @Body() body: ForgotPasswordDto) {
    const originHeader =
      req.headers.origin || process.env.FRONTEND_URL || 'http://localhost:3000';
    return this.authService.forgotPassword(body.email, originHeader);
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('reset-password')
  async resetPassword(@Body() body: ResetPasswordDto) {
    return this.authService.resetPassword(body.token, body.newPassword);
  }

  @Get('providers')
  getOAuthProviders() {
    return this.authService.getOAuthProviders();
  }

  @Get('oauth/:provider')
  async oauthStart(
    @Param('provider') provider: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (provider !== 'google' && provider !== 'github') {
      throw new BadRequestException('Unsupported OAuth provider');
    }

    const proto =
      (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0] ||
      req.protocol ||
      'http';
    const host =
      (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0] ||
      req.get('host') ||
      'localhost:3001';
    const backendPrefix = host.includes('.vercel.app') ? '/_/backend' : '';
    const callbackUrl = process.env.BACKEND_PUBLIC_URL?.replace(/\/+$/, '')
      ? `${process.env.BACKEND_PUBLIC_URL.replace(/\/+$/, '')}/auth/oauth/${provider}/callback`
      : `${proto}://${host}${backendPrefix}/auth/oauth/${provider}/callback`;
    const frontendOrigin =
      process.env.FRONTEND_URL ||
      (host.includes('.vercel.app')
        ? `${proto}://${host}`
        : 'http://localhost:3000');

    const url = await this.authService.createOAuthAuthorizeUrl(
      provider,
      callbackUrl,
      frontendOrigin,
    );
    return res.redirect(url);
  }

  @Get('oauth/:provider/callback')
  async oauthCallback(
    @Param('provider') provider: string,
    @Query('code') code: string,
    @Query('state') state: string,
    @Res() res: Response,
  ) {
    if (provider !== 'google' && provider !== 'github') {
      throw new BadRequestException('Unsupported OAuth provider');
    }
    if (!code || !state) {
      throw new BadRequestException('Missing OAuth code or state');
    }

    const redirectUrl = await this.authService.handleOAuthCallback(
      provider,
      code,
      state,
    );
    return res.redirect(redirectUrl);
  }

  @Post('oauth/exchange')
  async oauthExchange(
    @Body() body: OAuthExchangeDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.exchangeOAuthCode(body.code);
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }
}
