import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { DiscountType, TicketType } from '@prisma/client';

export class CreateTicketTierDto {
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

  @IsNumber()
  @Min(0)
  price: number;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @IsInt()
  @Min(1)
  capacity: number;

  @IsOptional()
  @IsEnum(TicketType)
  type?: TicketType;

  @IsDateString()
  saleStart: string;

  @IsDateString()
  saleEnd: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  earlyBirdPrice?: number;

  @IsOptional()
  @IsDateString()
  earlyBirdUntil?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  minPerOrder?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxPerOrder?: number;

  @IsOptional()
  @IsBoolean()
  isHidden?: boolean;
}

export class UpdateTicketTierDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  capacity?: number;

  @IsOptional()
  @IsDateString()
  saleStart?: string;

  @IsOptional()
  @IsDateString()
  saleEnd?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  earlyBirdPrice?: number;

  @IsOptional()
  @IsDateString()
  earlyBirdUntil?: string;

  @IsOptional()
  @IsBoolean()
  isHidden?: boolean;
}

export class CreateCouponDto {
  @IsOptional()
  @IsUUID()
  eventId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code: string;

  @IsEnum(DiscountType)
  discountType: DiscountType;

  @IsNumber()
  @Min(0.01)
  discountValue: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  maxUses?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  perUserLimit?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minOrderAmount?: number;

  @IsDateString()
  validFrom: string;

  @IsDateString()
  validUntil: string;
}

export class ValidateCouponDto {
  @IsString()
  @IsNotEmpty()
  code: string;

  @IsUUID()
  eventId: string;

  @IsNumber()
  @Min(0)
  subtotal: number;
}

export class TransferTicketDto {
  @IsEmail()
  recipientEmail: string;
}

export class CheckInTicketDto {
  @IsString()
  @IsNotEmpty()
  ticketCode: string;

  @IsOptional()
  @IsString()
  qrSignature?: string;

  @IsOptional()
  @IsUUID()
  eventId?: string;

  @IsOptional()
  @IsBoolean()
  override?: boolean;
}
