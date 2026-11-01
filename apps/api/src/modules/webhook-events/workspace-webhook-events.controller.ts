import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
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
  WebhookEventDto,
  WebhookEventListDto,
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
import { WebhookEventsService } from './webhook-events.service.js';

@ApiTags('Webhook Events')
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', format: 'uuid' })
@UseGuards(SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard)
@Controller('workspaces/:workspaceId/webhook-events')
export class WorkspaceWebhookEventsController {
  constructor(private readonly service: WebhookEventsService) {}

  @Get('failed')
  @Roles(TenantRole.Owner, TenantRole.Admin)
  @ApiOperation({ summary: 'List failed webhook events, without payloads (Owner or Admin)' })
  @ApiResponse({ status: 200, description: 'Newest 100 failed events' })
  async listFailed(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
  ): Promise<WebhookEventListDto> {
    return { items: await this.service.listFailed(workspace.id) };
  }

  @Post(':eventId/replay')
  @HttpCode(200)
  @Roles(TenantRole.Owner, TenantRole.Admin)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Queue a failed webhook event again (Owner or Admin)' })
  @ApiResponse({ status: 200, description: 'Event queued' })
  @ApiResponse({ status: 404, description: 'Not in this workspace' })
  @ApiResponse({ status: 409, description: 'Event is not failed' })
  async replay(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Req() req: Request,
  ): Promise<WebhookEventDto> {
    return this.service.replay(workspace.id, eventId, {
      userId: user.id,
      requestId: extractRequestCorrelationId(req),
    });
  }
}
