import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ConversationStatus, MESSAGE_TEXT_MAX_LENGTH } from '@repix/contracts';
import type { SendMessageInput, UpdateConversationStatusInput } from '@repix/contracts';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const STATUSES = Object.values(ConversationStatus);

export class ListConversationsQueryDto {
  @ApiPropertyOptional({ enum: STATUSES, default: ConversationStatus.Open })
  @IsOptional()
  @IsIn(STATUSES)
  status?: ConversationStatus;

  @ApiPropertyOptional({ description: 'Matches the contact name or channel ID' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;
}

export class SendMessageDto implements SendMessageInput {
  @ApiProperty({ maxLength: MESSAGE_TEXT_MAX_LENGTH })
  @IsString()
  @MaxLength(MESSAGE_TEXT_MAX_LENGTH)
  @Matches(/\S/, { message: 'text must not be blank' })
  text: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  clientMessageId: string;
}

export class UpdateConversationStatusDto implements UpdateConversationStatusInput {
  @ApiProperty({ enum: STATUSES })
  @IsIn(STATUSES)
  status: ConversationStatus;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion: number;
}
