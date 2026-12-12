import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentGatewayAdapter } from './payment-gateway.adapter';
import { PaymentsController, WebhooksController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [NotificationsModule],
  controllers: [PaymentsController, WebhooksController],
  providers: [PaymentsService, PaymentGatewayAdapter],
  exports: [PaymentsService, PaymentGatewayAdapter],
})
export class PaymentsModule {}
