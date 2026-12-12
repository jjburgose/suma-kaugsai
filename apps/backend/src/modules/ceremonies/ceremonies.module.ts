import { Module } from '@nestjs/common';
import { CeremoniesController } from './ceremonies.controller';
import { CeremoniesService } from './ceremonies.service';
import { CeremonyServicesCatalogController } from './ceremony-services.controller';
import { MalocasController } from './malocas.controller';

@Module({
  controllers: [CeremoniesController, CeremonyServicesCatalogController, MalocasController],
  providers: [CeremoniesService],
  exports: [CeremoniesService],
})
export class CeremoniesModule {}
