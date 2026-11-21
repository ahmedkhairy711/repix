import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { CopilotBrowserActorContextDto, CopilotPageContextDto } from '@repix/contracts';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class StartCopilotRunDto {
  @ApiProperty()
  @IsString()
  @MinLength(6)
  @MaxLength(80)
  publicKey!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  prompt!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({ enum: ['ar', 'en'] })
  @IsOptional()
  @IsIn(['ar', 'en'])
  locale?: 'ar' | 'en';

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  pageContext?: CopilotPageContextDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  identityToken?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  browserActorContext?: CopilotBrowserActorContextDto;
}

export class ConfirmActionExecutionDto {
  @ApiProperty()
  @IsString()
  @MinLength(6)
  @MaxLength(80)
  publicKey!: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(512)
  confirmationToken!: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  editedParams?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  identityToken?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  browserActorContext?: CopilotBrowserActorContextDto;
}

export class SubmitLocalFetchResultDto {
  @ApiProperty()
  @IsString()
  @MinLength(6)
  @MaxLength(80)
  publicKey!: string;

  @ApiProperty()
  @IsBoolean()
  ok!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  httpStatus!: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  redactedData: unknown;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  errorMessage?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  identityToken?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  browserActorContext?: CopilotBrowserActorContextDto;
}

export class WidgetApprovalsAuthDto {
  @ApiProperty()
  @IsString()
  @MinLength(6)
  @MaxLength(80)
  publicKey!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  identityToken?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  browserActorContext?: CopilotBrowserActorContextDto;
}

export class WidgetDecideApprovalDto extends WidgetApprovalsAuthDto {
  @ApiProperty({ enum: ['approve', 'reject'] })
  @IsIn(['approve', 'reject'])
  decision!: 'approve' | 'reject';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
