import { Module } from '@nestjs/common';
import { HealthCryptoService } from '../../common/crypto/health-crypto.service';
import { TaitaPanelController } from './taita-panel.controller';
import { TaitaPanelService } from './taita-panel.service';

@Module({
  controllers: [TaitaPanelController],
  providers: [TaitaPanelService, HealthCryptoService],
  exports: [TaitaPanelService],
})
export class TaitaPanelModule {}
