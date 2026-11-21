import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { TenantRole } from '@repix/contracts';
import type {
  AuthUserDto,
  CopilotPortalSessionDto,
  WorkspaceKnowledgeChatResponseDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import { CurrentUser, CurrentWorkspace } from '../../common/decorators/auth.decorators.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { WorkspaceMembershipGuard } from '../../common/guards/workspace-membership.guard.js';
import { WorkspaceRoleGuard } from '../../common/guards/workspace-role.guard.js';
import { CopilotPortalService } from './copilot-portal.service.js';
import { CreateCopilotPortalSessionDto } from './dto/copilot-portal.dto.js';
import { WorkspaceKnowledgeChatDto } from './dto/workspace-knowledge-chat.dto.js';
import { WorkspaceKnowledgeChatService } from './workspace-knowledge-chat.service.js';

const ALL_ROLES = [TenantRole.Owner, TenantRole.Admin, TenantRole.Agent] as const;

@ApiTags('Copilot Portal')
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', format: 'uuid' })
@UseGuards(SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard)
@Controller('workspaces/:workspaceId/copilot')
export class WorkspaceCopilotPortalController {
  constructor(
    private readonly portalService: CopilotPortalService,
    private readonly knowledgeChatService: WorkspaceKnowledgeChatService,
  ) {}

  @Post('portal-session')
  @HttpCode(200)
  @Roles(...ALL_ROLES)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiSecurity('csrf-header')
  @ApiOperation({
    summary: 'Create a short-lived Standalone Repix Assistant session for a workspace system',
  })
  @ApiResponse({ status: 200, description: 'Portal session metadata and short-lived token' })
  @ApiResponse({ status: 403, description: 'Cross-tenant access denied' })
  @ApiResponse({ status: 404, description: 'System not found in this workspace' })
  createPortalSession(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Body() dto: CreateCopilotPortalSessionDto,
  ): Promise<CopilotPortalSessionDto> {
    return this.portalService.createPortalSession(workspace.id, dto.systemId, user, workspace.role);
  }

  @Post('knowledge-chat')
  @HttpCode(200)
  @Roles(...ALL_ROLES)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiSecurity('csrf-header')
  @ApiOperation({
    summary: 'Chat directly with Repix AI grounded in approved workspace Knowledge Base entries',
  })
  @ApiResponse({ status: 200, description: 'Grounded assistant reply with workspace citations' })
  @ApiResponse({ status: 403, description: 'Cross-tenant access denied' })
  @ApiResponse({ status: 503, description: 'AI provider unavailable or not configured' })
  knowledgeChat(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Body() dto: WorkspaceKnowledgeChatDto,
  ): Promise<WorkspaceKnowledgeChatResponseDto> {
    return this.knowledgeChatService.chat(workspace, user.id, dto);
  }
}
