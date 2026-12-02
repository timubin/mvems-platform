import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { TicketService } from './ticket.service';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import {
  CheckInTicketDto,
  CreateCouponDto,
  CreateTicketTierDto,
  TransferTicketDto,
  UpdateTicketTierDto,
  ValidateCouponDto,
} from './dto/ticket.dto';

interface AuthenticatedRequest {
  user: {
    userId: string;
    email: string;
    role: Role;
  };
}

@Controller('tickets')
export class TicketController {
  constructor(private readonly ticketService: TicketService) {}

  @Get('event/:eventId')
  async getEventTiers(@Param('eventId') eventId: string) {
    return this.ticketService.getEventTiers(eventId, false);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Get('event/:eventId/manage')
  async getEventTiersForOrganizer(@Param('eventId') eventId: string) {
    return this.ticketService.getEventTiers(eventId, true);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.STAFF, Role.ORGANIZER, Role.SUPER_ADMIN)
  @Get('event/:eventId/checkins')
  async getEventCheckIns(
    @Req() req: AuthenticatedRequest,
    @Param('eventId') eventId: string,
  ) {
    return this.ticketService.getEventCheckIns(
      eventId,
      req.user.userId,
      req.user.role,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.STAFF, Role.ORGANIZER, Role.SUPER_ADMIN)
  @Post('check-in')
  async checkInTicket(
    @Req() req: AuthenticatedRequest,
    @Body() body: CheckInTicketDto,
  ) {
    return this.ticketService.checkInTicket(
      req.user.userId,
      req.user.role,
      body,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Post()
  async createTier(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateTicketTierDto,
  ) {
    return this.ticketService.createTier(req.user.userId, req.user.role, body);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Patch(':id')
  async updateTier(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: UpdateTicketTierDto,
  ) {
    return this.ticketService.updateTier(
      id,
      req.user.userId,
      req.user.role,
      body,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Delete(':id')
  async deleteTier(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.ticketService.deleteTier(id, req.user.userId, req.user.role);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Post('coupons')
  async createCoupon(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateCouponDto,
  ) {
    return this.ticketService.createCoupon(
      req.user.userId,
      req.user.role,
      body,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Get('coupons/event/:eventId')
  async getEventCoupons(
    @Req() req: AuthenticatedRequest,
    @Param('eventId') eventId: string,
  ) {
    return this.ticketService.getEventCoupons(
      req.user.userId,
      req.user.role,
      eventId,
    );
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('coupons/validate')
  async validateCoupon(
    @Req() req: AuthenticatedRequest,
    @Body() body: ValidateCouponDto,
  ) {
    return this.ticketService.validateCoupon(
      body.code,
      body.eventId,
      body.subtotal,
      req.user.userId,
    );
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('my')
  async getMyTickets(@Req() req: AuthenticatedRequest) {
    return this.ticketService.getMyTickets(req.user.userId);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post(':id/transfer')
  async transferTicket(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: TransferTicketDto,
  ) {
    return this.ticketService.transferTicket(
      req.user.userId,
      id,
      body.recipientEmail,
    );
  }
}
