import {
  Controller,
  Get,
  Patch,
  Post,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { UsersService } from './users.service';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import {
  AdminUpdateRoleDto,
  AdminUpdateStatusDto,
  AdminVerifyUserDto,
  AssignStaffDto,
  ChangePasswordDto,
  UpdateProfileDto,
} from './dto/users.dto';

interface AuthenticatedRequest {
  user: {
    userId: string;
    email: string;
    role: Role;
  };
}

@Controller('users')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('profile')
  async getProfile(@Req() req: AuthenticatedRequest) {
    return this.usersService.getProfile(req.user.userId);
  }

  @Patch('profile')
  async updateProfile(
    @Req() req: AuthenticatedRequest,
    @Body() body: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(req.user.userId, body);
  }

  @Patch('password')
  async changePassword(
    @Req() req: AuthenticatedRequest,
    @Body() body: ChangePasswordDto,
  ) {
    return this.usersService.changePassword(
      req.user.userId,
      body.currentPassword,
      body.newPassword,
    );
  }

  // Super Admin endpoints
  @Roles(Role.SUPER_ADMIN)
  @Get('admin/all')
  async adminListUsers(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('role') role?: Role,
  ) {
    return this.usersService.adminListUsers(
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 20,
      search,
      role,
    );
  }

  @Roles(Role.SUPER_ADMIN)
  @Patch('admin/:id/role')
  async adminUpdateRole(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: AdminUpdateRoleDto,
  ) {
    return this.usersService.adminUpdateRole(req.user.userId, id, body.role);
  }

  @Roles(Role.SUPER_ADMIN)
  @Patch('admin/:id/status')
  async adminUpdateStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: AdminUpdateStatusDto,
  ) {
    return this.usersService.adminUpdateStatus(
      req.user.userId,
      id,
      body.isActive,
    );
  }

  @Roles(Role.SUPER_ADMIN)
  @Patch('admin/:id/verify')
  async adminVerifyUser(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: AdminVerifyUserDto,
  ) {
    return this.usersService.adminVerifyUser(
      req.user.userId,
      id,
      body.isVerified,
    );
  }

  @Roles(Role.SUPER_ADMIN)
  @Get('admin/audit-logs')
  async getAuditLogs(@Query('limit') limit?: string) {
    return this.usersService.getAuditLogs(limit ? parseInt(limit, 10) : 50);
  }

  // Organizer & Staff endpoints
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Post('staff/assign')
  async assignStaff(
    @Req() req: AuthenticatedRequest,
    @Body() body: AssignStaffDto,
  ) {
    return this.usersService.assignStaffToEvent(
      req.user.userId,
      req.user.role,
      body.eventId,
      body.email,
    );
  }

  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Get('staff/event/:eventId')
  async listEventStaff(
    @Req() req: AuthenticatedRequest,
    @Param('eventId') eventId: string,
  ) {
    return this.usersService.listEventStaff(
      req.user.userId,
      req.user.role,
      eventId,
    );
  }

  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Delete('staff/:eventId/:userId')
  async removeStaff(
    @Req() req: AuthenticatedRequest,
    @Param('eventId') eventId: string,
    @Param('userId') userId: string,
  ) {
    return this.usersService.removeStaffFromEvent(
      req.user.userId,
      req.user.role,
      eventId,
      userId,
    );
  }

  @Roles(Role.STAFF, Role.ORGANIZER, Role.SUPER_ADMIN)
  @Get('staff/my-events')
  async getMyStaffEvents(@Req() req: AuthenticatedRequest) {
    return this.usersService.getStaffAssignedEvents(req.user.userId);
  }
}
