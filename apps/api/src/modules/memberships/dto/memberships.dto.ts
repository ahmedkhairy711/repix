import { ApiProperty } from '@nestjs/swagger';
import { TenantRole } from '@repix/contracts';
import type {
  AcceptInvitationByTokenInput,
  CreateWorkspaceInvitationInput,
  TenantRole as TenantRoleType,
  UpdateWorkspaceMemberRoleInput,
} from '@repix/contracts';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsString, MaxLength, MinLength } from 'class-validator';

const TENANT_ROLE_VALUES = Object.values(TenantRole);

function trimLowerString(value: unknown): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

function trimString(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateWorkspaceInvitationDto implements CreateWorkspaceInvitationInput {
  @ApiProperty({ example: 'sara@clinic.eg' })
  @Transform(({ value }) => trimLowerString(value))
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiProperty({ enum: TENANT_ROLE_VALUES, example: TenantRole.Agent })
  @IsIn(TENANT_ROLE_VALUES)
  role!: TenantRoleType;
}

export class UpdateWorkspaceMemberRoleDto implements UpdateWorkspaceMemberRoleInput {
  @ApiProperty({ enum: TENANT_ROLE_VALUES, example: TenantRole.Admin })
  @IsIn(TENANT_ROLE_VALUES)
  role!: TenantRoleType;
}

export class AcceptInvitationDto implements AcceptInvitationByTokenInput {
  @ApiProperty({ description: 'Single-use workspace invitation token' })
  @Transform(({ value }) => trimString(value))
  @IsString()
  @MinLength(20)
  @MaxLength(256)
  token!: string;
}
