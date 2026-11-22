import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class WorkspaceKnowledgeChatTurnInputDto {
  @ApiProperty({ enum: ['user', 'assistant'] })
  @IsIn(['user', 'assistant'])
  role!: 'user' | 'assistant';

  @ApiProperty({ maxLength: 1500 })
  @IsString()
  @MinLength(1)
  @MaxLength(1500)
  content!: string;
}

export class WorkspaceKnowledgeChatDto {
  @ApiProperty({ minLength: 1, maxLength: 1500 })
  @IsString()
  @MinLength(1)
  @MaxLength(1500)
  message!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  threadId?: string;

  @ApiPropertyOptional({ enum: ['ar', 'en'] })
  @IsOptional()
  @IsIn(['ar', 'en'])
  locale?: 'ar' | 'en';

  @ApiPropertyOptional({ type: [WorkspaceKnowledgeChatTurnInputDto], maxItems: 10 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => WorkspaceKnowledgeChatTurnInputDto)
  history?: WorkspaceKnowledgeChatTurnInputDto[];
}
