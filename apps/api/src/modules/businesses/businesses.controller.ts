import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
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
  BusinessProfileDto,
  OnboardingStatusDto,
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
import { BusinessesService } from './businesses.service.js';
import { UpdateBusinessProfileDto, UpdateWorkingHoursDto } from './dto/business-profile.dto.js';

@ApiTags('Business Profile')
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', format: 'uuid' })
@UseGuards(SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard)
@Controller('workspaces/:workspaceId')
export class BusinessesController {
  constructor(private readonly businessesService: BusinessesService) {}

  @Get('business-profile')
  @Roles(TenantRole.Owner, TenantRole.Admin, TenantRole.Agent)
  @ApiOperation({ summary: 'Read the business profile and working hours' })
  @ApiResponse({ status: 200, description: 'Business profile' })
  async getProfile(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
  ): Promise<BusinessProfileDto> {
    return this.businessesService.getProfile(workspace.id);
  }

  @Put('business-profile')
  @Roles(TenantRole.Owner, TenantRole.Admin)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Update the business profile (Owner or Admin)' })
  @ApiResponse({ status: 200, description: 'Updated business profile' })
  @ApiResponse({ status: 400, description: 'Field validation failed; nothing saved' })
  @ApiResponse({ status: 403, description: 'Insufficient role or cross-tenant access' })
  @ApiResponse({ status: 409, description: 'Stale version; nothing saved' })
  async updateProfile(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Body() dto: UpdateBusinessProfileDto,
    @Req() req: Request,
  ): Promise<BusinessProfileDto> {
    return this.businessesService.updateProfile(workspace.id, dto, {
      userId: user.id,
      requestId: extractRequestCorrelationId(req),
    });
  }

  @Put('business-profile/hours')
  @Roles(TenantRole.Owner, TenantRole.Admin)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Replace weekly working hours (Owner or Admin)' })
  @ApiResponse({ status: 200, description: 'Updated business profile' })
  @ApiResponse({ status: 400, description: 'Invalid or overlapping hours; nothing saved' })
  @ApiResponse({ status: 403, description: 'Insufficient role or cross-tenant access' })
  @ApiResponse({ status: 409, description: 'Stale version; nothing saved' })
  async updateHours(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Body() dto: UpdateWorkingHoursDto,
    @Req() req: Request,
  ): Promise<BusinessProfileDto> {
    return this.businessesService.updateHours(workspace.id, dto, {
      userId: user.id,
      requestId: extractRequestCorrelationId(req),
    });
  }

  @Get('onboarding-status')
  @Roles(TenantRole.Owner, TenantRole.Admin, TenantRole.Agent)
  @ApiOperation({ summary: 'Read setup progress derived from workspace data' })
  @ApiResponse({ status: 200, description: 'Onboarding status' })
  async getOnboardingStatus(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
  ): Promise<OnboardingStatusDto> {
    return this.businessesService.getOnboardingStatus(workspace.id);
  }
}
