import { IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class CreatePaymentIntentDto {
  @IsUUID()
  orderId: string;
}

export class InitSslCommerzDto {
  @IsUUID()
  orderId: string;
}

export class RefundOrderDto {
  @IsUUID()
  orderId: string;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  amount?: number;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class SslCommerzCallbackDto {
  @IsOptional()
  @IsString()
  tran_id?: string;

  @IsOptional()
  @IsString()
  val_id?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  amount?: string;

  @IsOptional()
  @IsString()
  value_a?: string; // orderId
}
