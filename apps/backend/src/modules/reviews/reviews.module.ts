import { Module } from '@nestjs/common';
import {
  HomeShowcasePublicController,
  ReviewsController,
  ReviewsSettingsController,
} from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  controllers: [HomeShowcasePublicController, ReviewsSettingsController, ReviewsController],
  providers: [ReviewsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
