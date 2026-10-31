import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { TenantRole } from '@repix/contracts';
import type {
  AuthUserDto,
  CreatedWorkspaceInvitationDto,
  WorkspaceInvitationListResponseDto,
  WorkspaceMemberDto,
  WorkspaceMemberListResponseDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import type { Request } from 'express';
import {
  CurrentUser,
  CurrentWorkspace,
  extractRequestCorrelationId,
} from '../../common/decorators/auth.decorators.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { WorkspaceMembershipGuard } from '../../common/guards/workspace-membership.guard.js';
import { WorkspaceRoleGuard } from '../../common/guards/workspace-role.guard.js';
import {
  CreateWorkspaceInvitationDto,
  UpdateWorkspaceMemberRoleDto,
} from './dto/memberships.dto.js';
import { MembershipsService } from './memberships.service.js';

@ApiTags('Workspace Team & RBAC')
@ApiCookieAuth()
@UseGuards(SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard)
@Controller('workspaces/:workspaceId')
export class WorkspaceMembersController {
  constructor(private readonly membershipsService: MembershipsService) {}

  @Get('members')
  @Roles(TenantRole.Owner, TenantRole.Admin, TenantRole.Agent)
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiOperation({ summary: 'List active members in the workspace (Owner, Admin, Agent)' })
  @ApiResponse({ status: 200, description: 'Active workspace members' })
  async listMembers(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
  ): Promise<WorkspaceMemberListResponseDto> {
    return this.membershipsService.listWorkspaceMembers(workspace.id);
  }

  @Patch('members/:memberId')
  @Roles(TenantRole.Owner, TenantRole.Admin)
  @ApiSecurity('csrf-header')
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'memberId', format: 'uuid' })
  @ApiOperation({ summary: 'Update a workspace member role (Owner or Admin within hierarchy)' })
  @ApiResponse({ status: 200, description: 'Updated workspace member' })
  @ApiResponse({ status: 403, description: 'Insufficient role or hierarchy violation' })
  @ApiResponse({ status: 409, description: 'Cannot demote the last active Owner' })
  async updateMemberRole(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() actor: AuthUserDto,
    @Param('memberId', new ParseUUIDPipe()) memberId: string,
    @Body() dto: UpdateWorkspaceMemberRoleDto,
    @Req() req: Request,
  ): Promise<WorkspaceMemberDto> {
    return this.membershipsService.updateMemberRole({
      workspace,
      actor,
      memberId,
      newRole: dto.role,
      requestId: extractRequestCorrelationId(req),
    });
  }

  @Delete('members/:memberId')
  @HttpCode(204)
  @Roles(TenantRole.Owner, TenantRole.Admin)
  @ApiSecurity('csrf-header')
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'memberId', format: 'uuid' })
  @ApiOperation({ summary: 'Revoke a member from the workspace and de-scope active sessions' })
  @ApiResponse({ status: 204, description: 'Member revoked and sessions de-scoped' })
  @ApiResponse({ status: 403, description: 'Insufficient role or hierarchy violation' })
  @ApiResponse({ status: 409, description: 'Cannot revoke the last active Owner' })
  async revokeMember(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() actor: AuthUserDto,
    @Param('memberId', new ParseUUIDPipe()) memberId: string,
    @Req() req: Request,
  ): Promise<void> {
    await this.membershipsService.revokeMember({
      workspace,
      actor,
      memberId,
      requestId: extractRequestCorrelationId(req),
    });
  }

  @Get('invitations')
  @Roles(TenantRole.Owner, TenantRole.Admin)
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiOperation({
    summary: 'List pending non-expired invitations for the workspace (Owner, Admin)',
  })
  @ApiResponse({ status: 200, description: 'Pending workspace invitations' })
  async listInvitations(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
  ): Promise<WorkspaceInvitationListResponseDto> {
    return this.membershipsService.listPendingWorkspaceInvitations(workspace.id);
  }

  @Post('invitations')
  @HttpCode(201)
  @Roles(TenantRole.Owner, TenantRole.Admin)
  @ApiSecurity('csrf-header')
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiOperation({ summary: 'Invite a teammate by Google email and return a one-time invite URL' })
  @ApiResponse({ status: 201, description: 'Invitation created and one-time inviteUrl returned' })
  @ApiResponse({ status: 403, description: 'Insufficient role' })
  @ApiResponse({ status: 409, description: 'Target email is already an active member' })
  async createInvitation(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() actor: AuthUserDto,
    @Body() dto: CreateWorkspaceInvitationDto,
    @Req() req: Request,
  ): Promise<CreatedWorkspaceInvitationDto> {
    return this.membershipsService.createInvitation({
      workspace,
      actor,
      dto,
      requestId: extractRequestCorrelationId(req),
    });
  }

  @Delete('invitations/:invitationId')
  @HttpCode(204)
  @Roles(TenantRole.Owner, TenantRole.Admin)
  @ApiSecurity('csrf-header')
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiParam({ name: 'invitationId', format: 'uuid' })
  @ApiOperation({ summary: 'Revoke a pending workspace invitation' })
  @ApiResponse({ status: 204, description: 'Pending invitation revoked' })
  async revokeInvitation(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() actor: AuthUserDto,
    @Param('invitationId', new ParseUUIDPipe()) invitationId: string,
    @Req() req: Request,
  ): Promise<void> {
    await this.membershipsService.revokeWorkspaceInvitation({
      workspace,
      actor,
      invitationId,
      requestId: extractRequestCorrelationId(req),
    });
  }
}
