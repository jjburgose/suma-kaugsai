import { Module } from '@nestjs/common';
import { MarketplaceTariffsController, StoresController } from './stores.controller';
import { StoresService } from './stores.service';
import { TariffsService } from './tariffs.service';

@Module({
  controllers: [MarketplaceTariffsController, StoresController],
  providers: [TariffsService, StoresService],
  exports: [TariffsService, StoresService],
})
export class StoresModule {}
