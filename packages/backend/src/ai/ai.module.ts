import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { ImageAiService } from './image-ai.service';
import { LambdaInvoker } from './lambda-invoker.service';

@Module({
  providers: [LambdaInvoker, AiService, ImageAiService],
  exports: [AiService, ImageAiService],
})
export class AiModule {}
