import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AI_API_KEY_MAX_LENGTH,
  AI_API_KEY_MIN_LENGTH,
  AI_BASE_URL_MAX_LENGTH,
  AI_BYO_MAX_MONTHLY_TOKEN_LIMIT,
  AI_MODEL_ID_MAX_LENGTH,
  AI_MODEL_ID_MIN_LENGTH,
  AiConfigMode,
  AiProviderId,
} from '@repix/contracts';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateWorkspaceAiConfigDto {
  @ApiProperty({ enum: Object.values(AiConfigMode) })
  @IsEnum(AiConfigMode)
  mode!: AiConfigMode;

  @ApiProperty({ enum: Object.values(AiProviderId) })
  @IsEnum(AiProviderId)
  provider!: AiProviderId;

  @ApiProperty({ example: 'gemini-3.5-flash-lite' })
  @IsString()
  @MinLength(AI_MODEL_ID_MIN_LENGTH)
  @MaxLength(AI_MODEL_ID_MAX_LENGTH)
  model!: string;

  @ApiPropertyOptional({
    example: 'https://api.groq.com/openai/v1',
    description:
      'OpenAI-compatible endpoint base URL (required when provider is openai_compatible in BYO-Key mode).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(AI_BASE_URL_MAX_LENGTH)
  baseUrl?: string | null;

  @ApiPropertyOptional({
    description:
      'Workspace BYO-Key API secret. Required when enabling BYO-Key or changing BYO provider; omit to keep existing key.',
  })
  @IsOptional()
  @IsString()
  @MinLength(AI_API_KEY_MIN_LENGTH)
  @MaxLength(AI_API_KEY_MAX_LENGTH)
  apiKey?: string;

  @ApiProperty({ example: 500000 })
  @IsInt()
  @Min(1)
  @Max(AI_BYO_MAX_MONTHLY_TOKEN_LIMIT)
  monthlyTokenLimit!: number;

  @ApiPropertyOptional({
    example: false,
    description:
      'When enabled, Repix automatically answers inbound messages from approved knowledge',
  })
  @IsOptional()
  @IsBoolean()
  autoReplyEnabled?: boolean;

  @ApiProperty({ example: 0 })
  @IsInt()
  @Min(0)
  expectedVersion!: number;
}

export class TestAiConnectionDto {
  @ApiPropertyOptional({ enum: Object.values(AiConfigMode) })
  @IsOptional()
  @IsEnum(AiConfigMode)
  mode?: AiConfigMode;

  @ApiPropertyOptional({ enum: Object.values(AiProviderId) })
  @IsOptional()
  @IsEnum(AiProviderId)
  provider?: AiProviderId;

  @ApiPropertyOptional({ example: 'gemini-3.5-flash-lite' })
  @IsOptional()
  @IsString()
  @MinLength(AI_MODEL_ID_MIN_LENGTH)
  @MaxLength(AI_MODEL_ID_MAX_LENGTH)
  model?: string;

  @ApiPropertyOptional({
    example: 'https://api.groq.com/openai/v1',
    description: 'Optional draft OpenAI-compatible base URL to test prior to saving.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(AI_BASE_URL_MAX_LENGTH)
  baseUrl?: string | null;

  @ApiPropertyOptional({
    description: 'Optional draft API key to test prior to saving. Never stored or logged.',
  })
  @IsOptional()
  @IsString()
  @MinLength(AI_API_KEY_MIN_LENGTH)
  @MaxLength(AI_API_KEY_MAX_LENGTH)
  apiKey?: string;
}

export class AiUsageQueryDto {
  @ApiPropertyOptional({ example: '2026-11', description: 'UTC month in YYYY-MM format' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month must be in YYYY-MM UTC format' })
  month?: string;
}
