import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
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
import { Throttle } from '@nestjs/throttler';
import { TenantRole } from '@repix/contracts';
import type {
  AssistantThreadDetailDto,
  AssistantThreadSummaryDto,
  AuthUserDto,
  CopilotPortalSessionDto,
  WorkspaceKnowledgeChatResponseDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import type { Response } from 'express';
import { CurrentUser, CurrentWorkspace } from '../../common/decorators/auth.decorators.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { WorkspaceMembershipGuard } from '../../common/guards/workspace-membership.guard.js';
import { WorkspaceRoleGuard } from '../../common/guards/workspace-role.guard.js';
import { AssistantThreadsService } from './assistant-threads.service.js';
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
    private readonly threadsService: AssistantThreadsService,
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

  @Post('knowledge-chat/stream')
  @HttpCode(200)
  @Roles(...ALL_ROLES)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiSecurity('csrf-header')
  @ApiOperation({
    summary: 'Stream grounded Workspace Knowledge Assistant replies over SSE and persist thread',
  })
  async streamKnowledgeChat(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Body() dto: WorkspaceKnowledgeChatDto,
    @Res() res: Response,
  ): Promise<void> {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    try {
      for await (const event of this.knowledgeChatService.streamChat(workspace, user.id, dto)) {
        res.write(`event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Knowledge chat stream error';
      res.write(
        `event: message.error\ndata: ${JSON.stringify({ code: 'STREAM_ERROR', message })}\n\n`,
      );
    } finally {
      res.end();
    }
  }

  @Get('threads')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'List persisted Workspace Knowledge Assistant threads for the caller' })
  listThreads(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
  ): Promise<AssistantThreadSummaryDto[]> {
    return this.threadsService.listThreads(workspace.id, user.id);
  }

  @Get('threads/:threadId')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Read a persisted Assistant thread and its messages' })
  @ApiResponse({ status: 404, description: 'Thread not found or owned by another user/workspace' })
  getThread(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('threadId', ParseUUIDPipe) threadId: string,
  ): Promise<AssistantThreadDetailDto> {
    return this.threadsService.getThread(workspace.id, user.id, threadId);
  }

  @Delete('threads/:threadId')
  @HttpCode(204)
  @Roles(...ALL_ROLES)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Delete a persisted Assistant thread belonging to the caller' })
  @ApiResponse({ status: 204, description: 'Thread deleted' })
  @ApiResponse({ status: 404, description: 'Thread not found' })
  deleteThread(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('threadId', ParseUUIDPipe) threadId: string,
  ): Promise<void> {
    return this.threadsService.deleteThread(workspace.id, user.id, threadId);
  }
}
