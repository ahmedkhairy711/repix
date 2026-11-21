import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UnprocessableEntityException,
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
import { AuthErrorCode, TenantRole } from '@repix/contracts';
import type {
  AuthUserDto,
  ChannelDto,
  ChannelListDto,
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
import { ChannelProviderRegistry } from './channel-provider.registry.js';
import { ChannelsService } from './channels.service.js';
import { ConnectChannelDto } from './dto/channels.dto.js';

const MANAGERS = [TenantRole.Owner, TenantRole.Admin] as const;

@ApiTags('Channels')
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', format: 'uuid' })
@UseGuards(SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard)
@Controller('workspaces/:workspaceId/channels')
export class ChannelsController {
  constructor(
    private readonly channelsService: ChannelsService,
    private readonly registry: ChannelProviderRegistry,
  ) {}

  @Get()
  @Roles(TenantRole.Owner, TenantRole.Admin, TenantRole.Agent)
  @ApiOperation({ summary: 'List connected channels and their status' })
  @ApiResponse({ status: 200, description: 'Channels, without credentials' })
  @ApiResponse({ status: 403, description: 'Cross-tenant access' })
  async list(@CurrentWorkspace() workspace: WorkspaceSummaryDto): Promise<ChannelListDto> {
    return { items: await this.channelsService.list(workspace.id) };
  }

  @Post()
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Connect or reconnect a WhatsApp or Messenger channel' })
  @ApiResponse({ status: 201, description: 'Channel connected (credentials encrypted at rest)' })
  @ApiResponse({ status: 409, description: 'Account already linked to another workspace' })
  @ApiResponse({ status: 422, description: 'Channel provider is not configured on this server' })
  async connect(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Body() dto: ConnectChannelDto,
    @Req() req: Request,
  ): Promise<ChannelDto> {
    if (!this.registry.find(dto.provider)) {
      throw new UnprocessableEntityException({
        code: AuthErrorCode.WebhookProviderNotFound,
        message: `Provider "${dto.provider}" is not configured on this server.`,
      });
    }
    return this.channelsService.connect(
      workspace.id,
      {
        provider: dto.provider,
        externalAccountId: dto.externalAccountId.trim(),
        displayName: dto.displayName.trim(),
        credentials: { accessToken: dto.accessToken.trim() },
      },
      { userId: user.id, requestId: extractRequestCorrelationId(req) },
    );
  }

  @Post(':channelId/refresh')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Check channel health with Meta Graph API' })
  @ApiResponse({ status: 200, description: 'Updated channel health status' })
  refresh(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Param('channelId', ParseUUIDPipe) channelId: string,
  ): Promise<ChannelDto> {
    return this.channelsService.refreshStatus(workspace.id, channelId);
  }

  @Delete(':channelId')
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Disconnect a channel and permanently erase its credentials' })
  @ApiResponse({ status: 200, description: 'Disconnected channel record' })
  disconnect(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('channelId', ParseUUIDPipe) channelId: string,
    @Req() req: Request,
  ): Promise<ChannelDto> {
    return this.channelsService.disconnect(workspace.id, channelId, {
      userId: user.id,
      requestId: extractRequestCorrelationId(req),
    });
  }
}
