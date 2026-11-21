import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AI_API_KEY_MAX_LENGTH,
  AI_API_KEY_MIN_LENGTH,
  AI_BYO_MAX_MONTHLY_TOKEN_LIMIT,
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

  @ApiProperty({ example: 'gemini-2.5-flash' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  model!: string;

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

  @ApiPropertyOptional({ example: 'gemini-2.5-flash' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  model?: string;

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
