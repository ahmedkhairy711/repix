import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import type {
  AuthUserDto,
  SessionStateDto,
  WorkspaceListResponseDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import type { Request } from 'express';
import {
  CurrentSession,
  CurrentUser,
  CurrentWorkspace,
  extractRequestCorrelationId,
} from '../../common/decorators/auth.decorators.js';
import type { AuthenticatedSessionContext } from '../../common/decorators/auth.decorators.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { WorkspaceMembershipGuard } from '../../common/guards/workspace-membership.guard.js';
import { CreateWorkspaceDto } from './dto/create-workspace.dto.js';
import { TenantsService } from './tenants.service.js';

@ApiTags('Workspaces')
@ApiCookieAuth()
@UseGuards(SessionAuthGuard)
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Post()
  @HttpCode(201)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Create a new isolated business workspace as Owner' })
  @ApiResponse({ status: 201, description: 'Workspace created and set active on current session' })
  @ApiResponse({ status: 409, description: 'Workspace slug already taken' })
  async createWorkspace(
    @CurrentSession() session: AuthenticatedSessionContext,
    @Body() dto: CreateWorkspaceDto,
    @Req() req: Request,
  ): Promise<WorkspaceSummaryDto> {
    return this.tenantsService.createWorkspaceForSession(
      session,
      dto,
      extractRequestCorrelationId(req),
    );
  }

  @Get()
  @ApiOperation({ summary: 'List workspaces where the caller holds an active membership' })
  @ApiResponse({ status: 200, description: 'Active workspace memberships' })
  async listWorkspaces(@CurrentUser() user: AuthUserDto): Promise<WorkspaceListResponseDto> {
    return this.tenantsService.listWorkspacesForUser(user.id);
  }

  @Get(':workspaceId')
  @UseGuards(WorkspaceMembershipGuard)
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiOperation({ summary: 'Get workspace summary (requires active membership in workspace)' })
  @ApiResponse({ status: 200, description: 'Verified workspace summary' })
  @ApiResponse({ status: 403, description: 'Cross-tenant access denied and audited' })
  getWorkspace(@CurrentWorkspace() workspace: WorkspaceSummaryDto): WorkspaceSummaryDto {
    return workspace;
  }

  @Post(':workspaceId/switch')
  @HttpCode(200)
  @UseGuards(WorkspaceMembershipGuard)
  @ApiSecurity('csrf-header')
  @ApiParam({ name: 'workspaceId', format: 'uuid' })
  @ApiOperation({ summary: 'Switch active session workspace after verifying membership' })
  @ApiResponse({ status: 200, description: 'Updated session state' })
  @ApiResponse({ status: 403, description: 'Cross-tenant switch denied and audited' })
  async switchWorkspace(
    @CurrentSession() session: AuthenticatedSessionContext,
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Req() req: Request,
  ): Promise<SessionStateDto> {
    return this.tenantsService.switchActiveWorkspace(
      session,
      workspace,
      extractRequestCorrelationId(req),
    );
  }
}
