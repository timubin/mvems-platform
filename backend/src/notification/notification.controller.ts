import { Controller, Get, Post, Body, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { IsNotEmpty, IsString, IsUUID } from 'class-validator';
import { NotificationService } from './notification.service';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

class BroadcastMessageDto {
  @IsUUID()
  eventId: string;

  @IsString()
  @IsNotEmpty()
  subject: string;

  @IsString()
  @IsNotEmpty()
  message: string;
}

interface AuthenticatedRequest {
  user: {
    userId: string;
    role: Role;
  };
}

@Controller('notifications')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get('my')
  async getMyNotifications(@Req() req: AuthenticatedRequest) {
    return this.notificationService.getMyNotifications(req.user.userId);
  }

  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Post('broadcast')
  async broadcast(
    @Req() req: AuthenticatedRequest,
    @Body() body: BroadcastMessageDto,
  ) {
    return this.notificationService.broadcastToEventAttendees(
      req.user.userId,
      req.user.role,
      body.eventId,
      body.subject,
      body.message,
    );
  }
}
