import { Module } from '@nestjs/common';
import { HealthCryptoService } from '../../common/crypto/health-crypto.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { SpiritualCleansingsController } from './spiritual-cleansings.controller';
import { SpiritualCleansingsService } from './spiritual-cleansings.service';

@Module({
  imports: [NotificationsModule],
  controllers: [SpiritualCleansingsController],
  providers: [SpiritualCleansingsService, HealthCryptoService],
  exports: [SpiritualCleansingsService],
})
export class SpiritualCleansingsModule {}
