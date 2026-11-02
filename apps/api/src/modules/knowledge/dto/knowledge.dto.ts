import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  KNOWLEDGE_ENTRY_STATES,
  KNOWLEDGE_ENTRY_TYPES,
  KNOWLEDGE_QUESTION_MAX_LENGTH,
  KNOWLEDGE_SEARCH_MAX_LENGTH,
} from '@repix/contracts';
import type {
  KnowledgeActionInput,
  KnowledgeEntryState,
  KnowledgeEntryType,
  KnowledgeListQuery,
  KnowledgePreviewInput,
} from '@repix/contracts';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

// Content is checked per type by `knowledge-content.policy`, which returns field-level codes.

export class ListKnowledgeQueryDto implements KnowledgeListQuery {
  @ApiPropertyOptional({ enum: KNOWLEDGE_ENTRY_TYPES })
  @IsOptional()
  @IsIn(KNOWLEDGE_ENTRY_TYPES)
  type?: KnowledgeEntryType;

  @ApiPropertyOptional({ enum: KNOWLEDGE_ENTRY_STATES })
  @IsOptional()
  @IsIn(KNOWLEDGE_ENTRY_STATES)
  state?: KnowledgeEntryState;

  @ApiPropertyOptional({ maxLength: KNOWLEDGE_SEARCH_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(KNOWLEDGE_SEARCH_MAX_LENGTH)
  q?: string;
}

export class CreateKnowledgeEntryDto {
  @ApiProperty({ enum: KNOWLEDGE_ENTRY_TYPES })
  @IsIn(KNOWLEDGE_ENTRY_TYPES)
  type!: KnowledgeEntryType;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'Shape depends on `type`.',
  })
  @IsObject()
  content!: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Save and approve in one step.' })
  @IsOptional()
  @IsBoolean()
  approve?: boolean;
}

export class UpdateKnowledgeEntryDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'Shape depends on the entry type.',
  })
  @IsObject()
  content!: Record<string, unknown>;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion!: number;
}

export class KnowledgeActionDto implements KnowledgeActionInput {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion!: number;
}

export class KnowledgePreviewDto implements KnowledgePreviewInput {
  @ApiProperty({ minLength: 1, maxLength: KNOWLEDGE_QUESTION_MAX_LENGTH })
  @IsString()
  @MaxLength(KNOWLEDGE_QUESTION_MAX_LENGTH)
  @Matches(/[\p{L}\p{N}]/u, { message: 'QUESTION_EMPTY' })
  question!: string;
}
