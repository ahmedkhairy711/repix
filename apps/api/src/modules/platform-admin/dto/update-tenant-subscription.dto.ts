import { ApiPropertyOptional } from '@nestjs/swagger';
import { PlanTier, WorkspaceStatus } from '@repix/contracts';
import type {
  PlanTier as PlanTierType,
  UpdateTenantSubscriptionInput,
  WorkspaceStatus as WorkspaceStatusType,
} from '@repix/contracts';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class UpdateTenantSubscriptionDto implements UpdateTenantSubscriptionInput {
  @ApiPropertyOptional({ enum: Object.values(PlanTier) })
  @IsOptional()
  @IsEnum(PlanTier)
  planTier?: PlanTierType;

  @ApiPropertyOptional({ enum: Object.values(WorkspaceStatus) })
  @IsOptional()
  @IsEnum(WorkspaceStatus)
  status?: WorkspaceStatusType;

  @ApiPropertyOptional({ nullable: true, example: '2026-12-31T23:59:59.000Z' })
  @IsOptional()
  @ValidateIf((_obj, val) => val !== null)
  @IsISO8601()
  trialEndsAt?: string | null;

  @ApiPropertyOptional({ minimum: 1, maximum: 365, example: 14 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  extendTrialDays?: number;

  @ApiPropertyOptional({ nullable: true, maxLength: 255 })
  @IsOptional()
  @ValidateIf((_obj, val) => val !== null)
  @IsString()
  @MaxLength(255)
  statusReason?: string | null;
}
