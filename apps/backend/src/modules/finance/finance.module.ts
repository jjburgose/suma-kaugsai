import { Module } from '@nestjs/common';
import { StoresModule } from '../stores/stores.module';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { PartnerFinanceService } from './partner-finance.service';

@Module({
  imports: [StoresModule],
  controllers: [FinanceController],
  providers: [FinanceService, PartnerFinanceService],
  exports: [FinanceService, PartnerFinanceService],
})
export class FinanceModule {}
