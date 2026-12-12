import { Module } from '@nestjs/common';
import {
  AuditController,
  ContentController,
  ReportsController,
  SettingsController,
} from './governance.controller';
import { GovernanceService } from './governance.service';

@Module({
  controllers: [
    AuditController,
    SettingsController,
    ContentController,
    ReportsController,
  ],
  providers: [GovernanceService],
  exports: [GovernanceService],
})
export class GovernanceModule {}
