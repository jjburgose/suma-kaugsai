import { Module } from '@nestjs/common';
import { HealthCryptoService } from '../../common/crypto/health-crypto.service';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';

@Module({
  controllers: [BillingController],
  providers: [BillingService, HealthCryptoService],
  exports: [BillingService],
})
export class BillingModule {}
