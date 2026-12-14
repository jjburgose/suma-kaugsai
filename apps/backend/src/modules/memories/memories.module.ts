import { Module } from '@nestjs/common';
import { MediaEmbedValidatorService } from './media-embed-validator.service';
import { MemoriesController } from './memories.controller';
import { MemoriesService } from './memories.service';

@Module({
  controllers: [MemoriesController],
  providers: [MemoriesService, MediaEmbedValidatorService],
  exports: [MemoriesService, MediaEmbedValidatorService],
})
export class MemoriesModule {}
