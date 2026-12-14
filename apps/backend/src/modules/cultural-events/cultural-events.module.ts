import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { CulturalEventsController } from './cultural-events.controller';
import { CulturalEventsService } from './cultural-events.service';

@Module({
  imports: [NotificationsModule],
  controllers: [CulturalEventsController],
  providers: [CulturalEventsService],
  exports: [CulturalEventsService],
})
export class CulturalEventsModule {}
