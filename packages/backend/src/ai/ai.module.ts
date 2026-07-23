import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { BedrockService } from './bedrock.service';

@Module({
  providers: [AiService, BedrockService],
  exports: [AiService, BedrockService],
})
export class AiModule {}
