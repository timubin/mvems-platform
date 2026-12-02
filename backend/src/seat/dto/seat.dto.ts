import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class GenerateSeatMapDto {
  @IsUUID()
  eventId: string;

  @IsOptional()
  @IsUUID()
  tierId?: string;

  @IsOptional()
  @IsString()
  section?: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  rows: string[];

  @IsInt()
  @Min(1)
  @Max(50)
  seatsPerRow: number;

  @IsOptional()
  @IsBoolean()
  markFirstAccessible?: boolean;
}

export class LockSeatDto {
  @IsUUID()
  eventId: string;
}

export class ReserveSeatsDto {
  @IsUUID()
  eventId: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsUUID(undefined, { each: true })
  seatIds: string[];

  @IsBoolean()
  reserve: boolean;
}
