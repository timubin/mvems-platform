import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';

interface AuthenticatedRequest {
  user: {
    userId: string;
    email: string;
    role: Role;
  };
}

@Controller('analytics')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Get('event/:id')
  async getEventMetrics(
    @Req() req: AuthenticatedRequest,
    @Param('id') eventId: string,
  ) {
    return this.analyticsService.getEventDashboardMetrics(
      eventId,
      req.user.userId,
      req.user.role,
    );
  }

  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Get('event/:id/attendees')
  async getAttendeeReport(
    @Req() req: AuthenticatedRequest,
    @Param('id') eventId: string,
  ) {
    return this.analyticsService.getAttendeeListReport(
      eventId,
      req.user.userId,
      req.user.role,
    );
  }

  @Roles(Role.SUPER_ADMIN)
  @Get('platform')
  async getPlatformStats() {
    return this.analyticsService.getPlatformMetrics();
  }
}
