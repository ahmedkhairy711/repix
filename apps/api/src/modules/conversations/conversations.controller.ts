import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  type MessageEvent,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Sse,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ConversationStatus, TenantRole } from '@repix/contracts';
import type {
  AuthUserDto,
  ConversationDetailDto,
  ConversationListDto,
  ConversationSummaryDto,
  MessageDto,
  SuggestAiReplyResultDto,
  UnreadSummaryDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import { CurrentUser, CurrentWorkspace } from '../../common/decorators/auth.decorators.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { WorkspaceMembershipGuard } from '../../common/guards/workspace-membership.guard.js';
import { WorkspaceRoleGuard } from '../../common/guards/workspace-role.guard.js';
import { ConversationsService } from './conversations.service.js';
import {
  ListConversationsQueryDto,
  SendMessageDto,
  SuggestAiReplyDto,
  UpdateConversationAiStateDto,
  UpdateConversationStatusDto,
} from './dto/conversations.dto.js';
import { InboxAiService } from './inbox-ai.service.js';
import { InboxEventsService } from './inbox-events.service.js';

const ALL_ROLES = [TenantRole.Owner, TenantRole.Admin, TenantRole.Agent] as const;

@ApiTags('Inbox')
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', format: 'uuid' })
@UseGuards(SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard)
@Controller('workspaces/:workspaceId/conversations')
export class ConversationsController {
  constructor(
    private readonly service: ConversationsService,
    private readonly inboxAi: InboxAiService,
    private readonly inboxEvents: InboxEventsService,
  ) {}

  @Get()
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'List conversations, newest activity first' })
  @ApiResponse({ status: 200, description: 'A page of conversations' })
  list(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Query() query: ListConversationsQueryDto,
  ): Promise<ConversationListDto> {
    return this.service.list(workspace.id, user.id, {
      status: query.status ?? ConversationStatus.Open,
      q: query.q,
      cursor: query.cursor,
    });
  }

  @Get('unread')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Count conversations with messages the caller has not seen' })
  unread(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
  ): Promise<UnreadSummaryDto> {
    return this.service.unreadSummary(workspace.id, user.id);
  }

  @Sse('events')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Subscribe to real-time tenant-isolated inbox events (SSE)' })
  events(@CurrentWorkspace() workspace: WorkspaceSummaryDto): Observable<MessageEvent> {
    return this.inboxEvents.subscribe(workspace.id);
  }

  @Get(':conversationId')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Read a conversation and its latest 200 messages' })
  @ApiResponse({ status: 404, description: 'Not in this workspace' })
  get(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
  ): Promise<ConversationDetailDto> {
    return this.service.get(workspace.id, user.id, conversationId);
  }

  @Post(':conversationId/read')
  @HttpCode(204)
  @Roles(...ALL_ROLES)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Mark the conversation as read for the caller' })
  markRead(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
  ): Promise<void> {
    return this.service.markRead(workspace.id, conversationId, user.id);
  }

  @Get(':conversationId/messages/:messageId/attachments/:index')
  @Roles(...ALL_ROLES)
  @Header('Cache-Control', 'private, max-age=300')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'Fetch an image attachment from the channel, without storing it' })
  @ApiResponse({ status: 404, description: 'No such image' })
  @ApiResponse({ status: 502, description: 'The channel no longer has the image' })
  async attachment(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Param('index', ParseIntPipe) index: number,
  ): Promise<StreamableFile> {
    const content = await this.service.getAttachment(
      workspace.id,
      conversationId,
      messageId,
      index,
    );
    return new StreamableFile(content.data, { type: content.contentType, disposition: 'inline' });
  }

  @Post(':conversationId/messages')
  @Roles(...ALL_ROLES)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Queue a text reply' })
  @ApiResponse({ status: 201, description: 'Reply stored as pending' })
  @ApiResponse({ status: 409, description: 'Channel disconnected' })
  @ApiResponse({ status: 422, description: 'Reply window closed' })
  sendMessage(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: SendMessageDto,
  ): Promise<MessageDto> {
    return this.service.sendMessage(workspace.id, conversationId, dto, user.id);
  }

  @Post(':conversationId/messages/:messageId/retry')
  @HttpCode(200)
  @Roles(...ALL_ROLES)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Queue a failed reply again' })
  @ApiResponse({ status: 409, description: 'Reply is not failed' })
  retryMessage(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
  ): Promise<MessageDto> {
    return this.service.retryMessage(workspace.id, conversationId, messageId);
  }

  @Patch(':conversationId')
  @Roles(...ALL_ROLES)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Set the conversation status' })
  @ApiResponse({ status: 409, description: 'Stale version' })
  updateStatus(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: UpdateConversationStatusDto,
  ): Promise<ConversationSummaryDto> {
    return this.service.updateStatus(
      workspace.id,
      user.id,
      conversationId,
      dto.status,
      dto.expectedVersion,
    );
  }

  @Patch(':conversationId/ai-state')
  @Roles(...ALL_ROLES)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Pause or resume automatic AI replies on this conversation' })
  @ApiResponse({ status: 409, description: 'Stale version' })
  updateAiState(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: UpdateConversationAiStateDto,
  ): Promise<ConversationSummaryDto> {
    return this.service.updateAiState(
      workspace.id,
      user.id,
      conversationId,
      dto.aiPaused,
      dto.expectedVersion,
    );
  }

  @Post(':conversationId/ai-suggest')
  @HttpCode(200)
  @Roles(...ALL_ROLES)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiSecurity('csrf-header')
  @ApiOperation({
    summary: 'Draft a reply grounded strictly in approved workspace knowledge entries',
  })
  @ApiResponse({ status: 200, description: 'Grounded draft or human-handoff recommendation' })
  @ApiResponse({ status: 404, description: 'Conversation not in this workspace' })
  @ApiResponse({ status: 409, description: 'Conversation changed while drafting (stale version)' })
  suggestAiReply(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: SuggestAiReplyDto,
  ): Promise<SuggestAiReplyResultDto> {
    return this.inboxAi.suggestReply(workspace.id, user.id, conversationId, dto.expectedVersion);
  }
}
