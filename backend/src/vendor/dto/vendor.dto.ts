import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateBoothDto {
  @IsUUID()
  eventId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  rentalFee?: number;
}

export class ApplyVendorDto {
  @IsUUID()
  eventId: string;

  @IsOptional()
  @IsUUID()
  boothId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  businessName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  boothRequirements?: string;
}

export class ProcessVendorApplicationDto {
  @IsIn(['APPROVED', 'REJECTED', 'WAITLISTED'])
  action: 'APPROVED' | 'REJECTED' | 'WAITLISTED';

  @IsOptional()
  @IsUUID()
  boothId?: string;
}

export class CollectLeadDto {
  @IsUUID()
  attendeeId: string;
}
