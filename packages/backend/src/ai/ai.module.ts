import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { LambdaInvoker } from './lambda-invoker.service';

@Module({
  providers: [LambdaInvoker, AiService],
  exports: [AiService],
})
export class AiModule {}
