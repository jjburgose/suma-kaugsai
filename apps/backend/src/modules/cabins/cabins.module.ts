import { Module } from '@nestjs/common';
import { StoresModule } from '../stores/stores.module';
import { CabinsController } from './cabins.controller';
import { CabinsService } from './cabins.service';

@Module({
  imports: [StoresModule],
  controllers: [CabinsController],
  providers: [CabinsService],
  exports: [CabinsService],
})
export class CabinsModule {}
