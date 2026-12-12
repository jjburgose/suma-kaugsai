import { Module } from '@nestjs/common';
import { TaitasController } from './taitas.controller';
import { TaitasService } from './taitas.service';

@Module({
  controllers: [TaitasController],
  providers: [TaitasService],
  exports: [TaitasService],
})
export class TaitasModule {}
