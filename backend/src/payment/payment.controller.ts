import {
  Controller,
  Get,
  Post,
  Body,
  Headers,
  Req,
  Res,
  Query,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request, Response } from 'express';
import { Role } from '@prisma/client';
import { PaymentService } from './payment.service';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import {
  CreatePaymentIntentDto,
  InitSslCommerzDto,
  RefundOrderDto,
  SslCommerzCallbackDto,
} from './dto/payment.dto';

interface AuthenticatedRequest {
  user: {
    userId: string;
    email: string;
    role: Role;
  };
}

@Controller('payment')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Get('config')
  getGatewayConfig() {
    return this.paymentService.getGatewayStatus();
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('intent')
  async createPaymentIntent(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreatePaymentIntentDto,
  ) {
    return this.paymentService.createPaymentIntent(
      body.orderId,
      req.user.userId,
    );
  }

  @Post('webhook/stripe')
  async handleStripeWebhook(
    @Headers('stripe-signature') signature: string,
    @Req() req: RawBodyRequest<Request>,
  ) {
    if (!signature || !req.rawBody) {
      throw new BadRequestException('Missing Stripe signature or raw body');
    }
    return this.paymentService.handleStripeWebhook(signature, req.rawBody);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('sslcommerz/init')
  async initSslCommerz(
    @Req() req: AuthenticatedRequest,
    @Body() body: InitSslCommerzDto,
  ) {
    return this.paymentService.initSslCommerzSession(
      body.orderId,
      req.user.userId,
    );
  }

  @Post('sslcommerz/ipn')
  async sslCommerzIpn(@Body() body: SslCommerzCallbackDto) {
    if (body.status === 'VALID' && body.value_a) {
      await this.paymentService.verifyAndCompleteSslCommerz(
        body.value_a,
        body.val_id,
        body.tran_id,
      );
    }
    return { received: true };
  }

  @Post('sslcommerz/success')
  async sslCommerzSuccess(
    @Query('orderId') orderId: string,
    @Body() body: SslCommerzCallbackDto,
    @Res() res: Response,
  ) {
    const resolvedOrderId = orderId || body.value_a || '';
    const frontendUrl =
      process.env.CORS_ORIGIN?.split(',')[0]?.trim() || 'http://localhost:3000';

    try {
      await this.paymentService.verifyAndCompleteSslCommerz(
        resolvedOrderId,
        body.val_id,
        body.tran_id,
      );
      return res.redirect(
        `${frontendUrl}/checkout/success?orderId=${encodeURIComponent(resolvedOrderId)}`,
      );
    } catch {
      return res.redirect(
        `${frontendUrl}/checkout?error=payment_verification_failed`,
      );
    }
  }

  @Post('sslcommerz/fail')
  sslCommerzFail(@Res() res: Response) {
    const frontendUrl =
      process.env.CORS_ORIGIN?.split(',')[0]?.trim() || 'http://localhost:3000';
    return res.redirect(`${frontendUrl}/checkout?error=payment_failed`);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Post('refund')
  async refundOrder(@Body() body: RefundOrderDto) {
    return this.paymentService.processGatewayRefund(
      body.orderId,
      body.amount ?? 0,
      body.reason,
    );
  }
}
