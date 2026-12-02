import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Patch,
  Req,
} from '@nestjs/common';
import { VendorService } from './vendor.service';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import {
  ApplyVendorDto,
  CollectLeadDto,
  CreateBoothDto,
  ProcessVendorApplicationDto,
} from './dto/vendor.dto';

interface AuthenticatedRequest {
  user: {
    userId: string;
    email: string;
    role: Role;
  };
}

@Controller('vendor')
export class VendorController {
  constructor(private readonly vendorService: VendorService) {}

  @Get('calls')
  async getOpenVendorCalls() {
    return this.vendorService.getOpenVendorCalls();
  }

  @Get('map/:eventId')
  async getMap(@Param('eventId') eventId: string) {
    return this.vendorService.getVenueMapBooths(eventId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.VENDOR, Role.SUPER_ADMIN)
  @Post('apply')
  async apply(@Req() req: AuthenticatedRequest, @Body() body: ApplyVendorDto) {
    return this.vendorService.applyForBooth(req.user.userId, body);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.VENDOR, Role.SUPER_ADMIN)
  @Get('my-applications')
  async getMyApplications(@Req() req: AuthenticatedRequest) {
    return this.vendorService.getMyApplications(req.user.userId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Get('applications')
  async getOrganizerApplications(
    @Req() req: AuthenticatedRequest,
    @Query('eventId') eventId?: string,
  ) {
    return this.vendorService.getOrganizerApplications(
      req.user.userId,
      req.user.role,
      eventId,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Patch('application/:id')
  async process(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: ProcessVendorApplicationDto,
  ) {
    return this.vendorService.processApplication(
      id,
      req.user.userId,
      req.user.role,
      body.action,
      body.boothId,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Post('booths')
  async createBooth(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateBoothDto,
  ) {
    return this.vendorService.createBooth(req.user.userId, req.user.role, body);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ORGANIZER, Role.SUPER_ADMIN)
  @Get('booths/manage')
  async getOrganizerBooths(
    @Req() req: AuthenticatedRequest,
    @Query('eventId') eventId?: string,
  ) {
    return this.vendorService.getOrganizerBooths(
      req.user.userId,
      req.user.role,
      eventId,
    );
  }

  @Get('booths/:id')
  async getBoothById(@Param('id') id: string) {
    return this.vendorService.getBoothById(id);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.VENDOR, Role.SUPER_ADMIN)
  @Post('lead')
  async collectLead(
    @Req() req: AuthenticatedRequest,
    @Body() body: CollectLeadDto,
  ) {
    return this.vendorService.collectLead(req.user.userId, body.attendeeId);
  }
}
