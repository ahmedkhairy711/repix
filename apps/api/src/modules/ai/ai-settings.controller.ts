import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiParam, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { TenantRole } from '@repix/contracts';
import type {
  AiCatalogDto,
  AiConnectionTestResultDto,
  AuthUserDto,
  MonthlyAiUsageSummaryDto,
  WorkspaceAiConfigDto,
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
import { AiConfigService } from './ai-config.service.js';
import { AiExecutionService } from './ai-execution.service.js';
import { AiUsageService } from './ai-usage.service.js';
import {
  AiUsageQueryDto,
  TestAiConnectionDto,
  UpdateWorkspaceAiConfigDto,
} from './dto/ai-settings.dto.js';

const ALL_ROLES = [TenantRole.Owner, TenantRole.Admin, TenantRole.Agent] as const;
const MANAGERS = [TenantRole.Owner, TenantRole.Admin] as const;

@ApiTags('AI Settings')
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', format: 'uuid' })
@UseGuards(SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard)
@Controller('workspaces/:workspaceId/ai')
export class AiSettingsController {
  constructor(
    private readonly aiConfigService: AiConfigService,
    private readonly aiExecutionService: AiExecutionService,
    private readonly aiUsageService: AiUsageService,
  ) {}

  @Get('catalog')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Return supported AI providers, curated models, and quota bounds' })
  getCatalog(): AiCatalogDto {
    return this.aiConfigService.getCatalog();
  }

  @Get('config')
  @Roles(...ALL_ROLES)
  @ApiOperation({
    summary: 'Read effective workspace AI configuration (Agents receive redacted status)',
  })
  getConfig(@CurrentWorkspace() workspace: WorkspaceSummaryDto): Promise<WorkspaceAiConfigDto> {
    return this.aiConfigService.getEffectiveConfig(workspace.id, workspace.role);
  }

  @Patch('config')
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Update workspace AI mode, provider, model, BYO-Key, and quota limit' })
  updateConfig(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Body() dto: UpdateWorkspaceAiConfigDto,
    @Req() req: Request,
  ): Promise<WorkspaceAiConfigDto> {
    return this.aiConfigService.updateConfig(
      workspace.id,
      user.id,
      dto,
      extractRequestCorrelationId(req),
    );
  }

  @Post('config/test-connection')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Verify saved or draft AI provider credentials and measure latency' })
  testConnection(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Body() dto: TestAiConnectionDto,
    @Req() req: Request,
  ): Promise<AiConnectionTestResultDto> {
    return this.aiExecutionService.testConnection(
      workspace.id,
      user.id,
      dto,
      extractRequestCorrelationId(req),
    );
  }

  @Get('usage')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Read UTC monthly AI usage and estimated USD cost summary' })
  getUsage(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Query() query: AiUsageQueryDto,
  ): Promise<MonthlyAiUsageSummaryDto> {
    return this.aiUsageService.getMonthlySummary(workspace.id, query.month);
  }
}
