import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { TenantRole } from '@repix/contracts';
import type { ChannelListDto, WorkspaceSummaryDto } from '@repix/contracts';
import { CurrentWorkspace } from '../../common/decorators/auth.decorators.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { WorkspaceMembershipGuard } from '../../common/guards/workspace-membership.guard.js';
import { WorkspaceRoleGuard } from '../../common/guards/workspace-role.guard.js';
import { ChannelsService } from './channels.service.js';

@ApiTags('Channels')
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', format: 'uuid' })
@UseGuards(SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard)
@Controller('workspaces/:workspaceId/channels')
export class ChannelsController {
  constructor(private readonly channelsService: ChannelsService) {}

  @Get()
  @Roles(TenantRole.Owner, TenantRole.Admin, TenantRole.Agent)
  @ApiOperation({ summary: 'List connected channels and their status' })
  @ApiResponse({ status: 200, description: 'Channels, without credentials' })
  @ApiResponse({ status: 403, description: 'Cross-tenant access' })
  async list(@CurrentWorkspace() workspace: WorkspaceSummaryDto): Promise<ChannelListDto> {
    return { items: await this.channelsService.list(workspace.id) };
  }
}
