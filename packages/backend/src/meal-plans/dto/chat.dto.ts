import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { ChatMessage, ChatRequest } from '@recipe-planner/shared';

class ChatMessageDto implements ChatMessage {
  @IsIn(['user', 'model'])
  role!: 'user' | 'model';

  @IsString()
  @MaxLength(4000)
  content!: string;
}

export class ChatDto implements ChatRequest {
  @IsString()
  @MinLength(1, { message: '메시지를 입력하세요.' })
  @MaxLength(2000)
  message!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => ChatMessageDto)
  history: ChatMessageDto[] = [];
}
