import {
  Controller,
  Get,
  Post,
  Delete,
  Patch,
  Body,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { SeatService } from './seat.service';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import {
  GenerateSeatMapDto,
  LockSeatDto,
  ReserveSeatsDto,
} from './dto/seat.dto';

interface AuthenticatedRequest {
  user: {
    userId: string;
    email: string;
    role: Role;
  };
}

@Controller('seats')
export class SeatController {
  constructor(
    private readonly seatService: SeatService,
    private readonly jwtService: JwtService,
  ) {}

  @Get('event/:eventId')
  async getEventSeats(@Param('eventId') eventId: string, @Req() req: Request) {
    let requesterId: string | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const decoded = this.jwtService.verify<{ sub: string }>(
          authHeader.slice(7),
          { secret: process.env.JWT_SECRET },
        );
        requesterId = decoded.sub;
      } catch {
        // Public viewer without valid token still receives seat availability
      }
    }
    return this.seatService.getEventSeats(eventId, requesterId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Post('generate')
  async generateSeats(
    @Req() req: AuthenticatedRequest,
    @Body() body: GenerateSeatMapDto,
  ) {
    return this.seatService.generateEventSeats(
      req.user.userId,
      req.user.role,
      body,
    );
  }

  @UseGuards(AuthGuard('jwt'))
  @Post(':seatId/lock')
  async lockSeat(
    @Req() req: AuthenticatedRequest,
    @Param('seatId') seatId: string,
    @Body() body: LockSeatDto,
  ) {
    return this.seatService.lockSeat(body.eventId, seatId, req.user.userId);
  }

  @UseGuards(AuthGuard('jwt'))
  @Delete(':seatId/lock')
  async releaseSeat(
    @Req() req: AuthenticatedRequest,
    @Param('seatId') seatId: string,
    @Body() body: LockSeatDto,
  ) {
    return this.seatService.releaseSeatLock(
      body.eventId,
      seatId,
      req.user.userId,
      req.user.role,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Patch('reserve')
  async reserveSeats(
    @Req() req: AuthenticatedRequest,
    @Body() body: ReserveSeatsDto,
  ) {
    return this.seatService.toggleReservedSeats(
      req.user.userId,
      req.user.role,
      body.eventId,
      body.seatIds,
      body.reserve,
    );
  }
}
