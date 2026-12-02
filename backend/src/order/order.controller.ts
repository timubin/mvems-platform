import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Response } from 'express';
import { Role } from '@prisma/client';
import { OrderService } from './order.service';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CancelOrderDto, CreateOrderDto } from './dto/order.dto';

interface AuthenticatedRequest {
  user: {
    userId: string;
    email: string;
    role: Role;
  };
}

@Controller('orders')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class OrderController {
  constructor(private readonly orderService: OrderService) {}

  @Post()
  async createOrder(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateOrderDto,
  ) {
    return this.orderService.createOrder(req.user.userId, body);
  }

  @Get('my')
  async getMyOrders(@Req() req: AuthenticatedRequest) {
    return this.orderService.getMyOrders(req.user.userId);
  }

  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Get('manage')
  async getManageOrders(
    @Req() req: AuthenticatedRequest,
    @Query('eventId') eventId?: string,
  ) {
    return this.orderService.getManageOrders(
      req.user.userId,
      req.user.role,
      eventId,
    );
  }

  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Get('export/csv')
  async exportCsv(
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
    @Query('eventId') eventId?: string,
  ) {
    const csv = await this.orderService.exportOrdersCsv(
      req.user.userId,
      req.user.role,
      eventId,
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="mvems-orders.csv"',
    );
    return res.send(csv);
  }

  @Get(':id')
  async getOrderById(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.orderService.getOrderById(id, req.user.userId, req.user.role);
  }

  @Post(':id/cancel')
  async cancelOrder(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: CancelOrderDto,
  ) {
    return this.orderService.cancelOrder(
      id,
      req.user.userId,
      req.user.role,
      body?.reason,
    );
  }
}
