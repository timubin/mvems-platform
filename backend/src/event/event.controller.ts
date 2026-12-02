import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { EventService } from './event.service';
import { CreateEventDto, UpdateEventDto } from './dto/event.dto';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';

interface RequestWithUser {
  user: {
    userId: string;
    email: string;
    role: Role;
  };
}

@Controller('events')
export class EventController {
  constructor(private readonly eventService: EventService) {}

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Post()
  async create(@Req() req: RequestWithUser, @Body() data: CreateEventDto) {
    return this.eventService.createEvent(req.user.userId, data);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Get('my')
  async findMyEvents(@Req() req: RequestWithUser) {
    return this.eventService.getOrganizerEvents(req.user.userId, req.user.role);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @Get('admin/pending')
  async findPendingEvents() {
    return this.eventService.getPendingApprovalEvents();
  }

  @Get()
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    return this.eventService.getAllPublicEvents(
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 10,
      search,
    );
  }

  @Get('sessions/upcoming')
  async getUpcomingSessions() {
    return this.eventService.getUpcomingSessions();
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('schedule/my')
  async getMySchedule(@Req() req: RequestWithUser) {
    return this.eventService.getMySchedule(req.user.userId);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('schedule/:sessionId')
  async saveToSchedule(
    @Req() req: RequestWithUser,
    @Param('sessionId') sessionId: string,
  ) {
    return this.eventService.saveSessionToSchedule(req.user.userId, sessionId);
  }

  @UseGuards(AuthGuard('jwt'))
  @Delete('schedule/:sessionId')
  async removeFromSchedule(
    @Req() req: RequestWithUser,
    @Param('sessionId') sessionId: string,
  ) {
    return this.eventService.removeSessionFromSchedule(
      req.user.userId,
      sessionId,
    );
  }

  @Get('id/:id')
  async findById(@Param('id') id: string) {
    return this.eventService.getEventById(id);
  }

  @Get(':slug')
  async findOne(@Param('slug') slug: string) {
    return this.eventService.getEventBySlug(slug);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Patch(':id')
  async update(
    @Req() req: RequestWithUser,
    @Param('id') id: string,
    @Body() data: UpdateEventDto,
  ) {
    return this.eventService.updateEvent(
      id,
      req.user.userId,
      req.user.role,
      data,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Post(':id/submit')
  async submitForReview(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.eventService.submitForReview(
      id,
      req.user.userId,
      req.user.role,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @Patch(':id/approve')
  async approve(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.eventService.approveEvent(req.user.userId, id);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @Patch(':id/reject')
  async reject(
    @Req() req: RequestWithUser,
    @Param('id') id: string,
    @Body() body?: { reason?: string },
  ) {
    return this.eventService.rejectEvent(req.user.userId, id, body?.reason);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Delete(':id')
  async remove(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.eventService.deleteEvent(id, req.user.userId, req.user.role);
  }
}
