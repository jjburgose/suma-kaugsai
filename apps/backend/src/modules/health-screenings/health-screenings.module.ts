import { Module } from '@nestjs/common';
import { HealthCryptoService } from '../../common/crypto/health-crypto.service';
import { HealthScreeningsController } from './health-screenings.controller';
import { HealthScreeningsService } from './health-screenings.service';

@Module({
  controllers: [HealthScreeningsController],
  providers: [HealthScreeningsService, HealthCryptoService],
  exports: [HealthScreeningsService],
})
export class HealthScreeningsModule {}
