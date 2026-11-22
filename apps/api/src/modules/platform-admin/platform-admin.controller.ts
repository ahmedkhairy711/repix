import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  PlatformAdminWorkspaceDto,
  PlatformAdminWorkspaceListResponseDto,
} from '@repix/contracts';
import type { Request } from 'express';
import {
  CurrentSession,
  type AuthenticatedSessionContext,
} from '../../common/decorators/auth.decorators.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { UpdateTenantSubscriptionDto } from './dto/update-tenant-subscription.dto.js';
import { PlatformAdminGuard } from './platform-admin.guard.js';
import { PlatformAdminService } from './platform-admin.service.js';

@ApiTags('platform-admin')
@Controller('platform-admin')
@UseGuards(SessionAuthGuard, PlatformAdminGuard)
export class PlatformAdminController {
  constructor(private readonly platformAdminService: PlatformAdminService) {}

  @Get('workspaces')
  @ApiOperation({ summary: 'List all workspaces with trial/plan status and usage counts' })
  async listWorkspaces(@Query('q') q?: string): Promise<PlatformAdminWorkspaceListResponseDto> {
    return this.platformAdminService.listWorkspaces(q);
  }

  @Patch('workspaces/:workspaceId/subscription')
  @ApiOperation({ summary: 'Update workspace plan tier, trial expiry, or suspend/activate status' })
  async updateWorkspaceSubscription(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() dto: UpdateTenantSubscriptionDto,
    @CurrentSession() session: AuthenticatedSessionContext,
    @Req() req: Request,
  ): Promise<PlatformAdminWorkspaceDto> {
    const headerReqId = req.headers['x-request-id'];
    const requestId =
      typeof headerReqId === 'string' && headerReqId.length > 0 ? headerReqId : null;
    return this.platformAdminService.updateTenantSubscription({
      workspaceId,
      actorUserId: session.user.id,
      input: dto,
      requestId,
    });
  }
}
