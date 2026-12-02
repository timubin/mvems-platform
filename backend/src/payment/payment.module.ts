import { Module } from '@nestjs/common';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';
import { TicketModule } from '../ticket/ticket.module';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [TicketModule, EmailModule],
  controllers: [PaymentController],
  providers: [PaymentService],
  exports: [PaymentService],
})
export class PaymentModule {}
