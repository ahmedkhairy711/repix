import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ApprovalRequestStatus, PolicyConditionDto, PolicyRuleEffect } from '@repix/contracts';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateActionPolicyRuleDto {
  @ApiProperty({ example: 'Escalate high discount' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ type: Array })
  @IsArray()
  conditions!: PolicyConditionDto[];

  @ApiProperty({ enum: Object.values(PolicyRuleEffect) })
  @IsEnum(PolicyRuleEffect)
  effect!: PolicyRuleEffect;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  approverRoles?: string[];

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  priority?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;
}

export class ListApprovalsQueryDto {
  @ApiPropertyOptional({ enum: Object.values(ApprovalRequestStatus) })
  @IsOptional()
  @IsEnum(ApprovalRequestStatus)
  status?: ApprovalRequestStatus;
}

export class DecideApprovalDto {
  @ApiProperty({ enum: ['approve', 'reject'] })
  @IsIn(['approve', 'reject'])
  decision!: 'approve' | 'reject';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
