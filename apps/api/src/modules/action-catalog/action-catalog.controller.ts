import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiParam, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { TenantRole } from '@repix/contracts';
import type {
  ActionDefinitionDto,
  AuthUserDto,
  BulkToggleActionsResultDto,
  CommitDiscoveredActionsResultDto,
  DryRunActionResultDto,
  EnrichDiscoveredActionsResultDto,
  ExternalSystemDto,
  ExternalSystemWithSecretsDto,
  ImportOpenApiResultDto,
  PreviewActionDiscoveryResultDto,
  SystemAuditSummaryDto,
  TestSystemHandshakeResultDto,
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
import { ActionDefinitionsService } from './action-definitions.service.js';
import { ActionDiscoveryService } from './action-discovery.service.js';
import {
  BulkToggleActionsDto,
  CreateActionDefinitionDto,
  CreateExternalSystemDto,
  DryRunActionDto,
  ImportOpenApiDto,
  RotateExternalSystemSecretsDto,
  UpdateActionDefinitionDto,
  UpdateExternalSystemDto,
} from './dto/action-catalog.dto.js';
import {
  CommitDiscoveredActionsDto,
  EnrichDiscoveredActionsDto,
  PreviewActionDiscoveryDto,
} from './dto/action-discovery.dto.js';
import { ExternalSystemsService } from './external-systems.service.js';

const ALL_ROLES = [TenantRole.Owner, TenantRole.Admin, TenantRole.Agent] as const;
const MANAGERS = [TenantRole.Owner, TenantRole.Admin] as const;

@ApiTags('Action Catalog')
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', format: 'uuid' })
@UseGuards(SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard)
@Controller('workspaces/:workspaceId/external-systems')
export class ActionCatalogController {
  constructor(
    private readonly systemsService: ExternalSystemsService,
    private readonly actionsService: ActionDefinitionsService,
    private readonly discoveryService: ActionDiscoveryService,
  ) {}

  @Get()
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'List connected external systems for the workspace' })
  listSystems(@CurrentWorkspace() workspace: WorkspaceSummaryDto): Promise<ExternalSystemDto[]> {
    return this.systemsService.list(workspace.id);
  }

  @Get(':systemId')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Read a single connected external system' })
  getSystem(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
  ): Promise<ExternalSystemDto> {
    return this.systemsService.getById(workspace.id, systemId);
  }

  @Post()
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Register an external system (returns generated secrets once)' })
  createSystem(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Body() dto: CreateExternalSystemDto,
    @Req() req: Request,
  ): Promise<ExternalSystemWithSecretsDto> {
    return this.systemsService.create(workspace.id, user.id, dto, extractRequestCorrelationId(req));
  }

  @Patch(':systemId')
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Update external system configuration or upgrade execution mode' })
  updateSystem(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
    @Body() dto: UpdateExternalSystemDto,
    @Req() req: Request,
  ): Promise<ExternalSystemWithSecretsDto> {
    return this.systemsService.update(
      workspace.id,
      systemId,
      user.id,
      dto,
      extractRequestCorrelationId(req),
    );
  }

  @Post(':systemId/rotate-secrets')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({
    summary: 'Rotate external system signing or service credentials (returned once)',
  })
  rotateSecrets(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
    @Body() dto: RotateExternalSystemSecretsDto,
    @Req() req: Request,
  ): Promise<ExternalSystemWithSecretsDto> {
    return this.systemsService.rotateSecrets(
      workspace.id,
      systemId,
      user.id,
      dto,
      extractRequestCorrelationId(req),
    );
  }

  @Post(':systemId/test-handshake')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Send a signed Act-As handshake verification ping' })
  testHandshake(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
    @Req() req: Request,
  ): Promise<TestSystemHandshakeResultDto> {
    return this.systemsService.testHandshake(
      workspace.id,
      systemId,
      user.id,
      extractRequestCorrelationId(req),
    );
  }

  @Get(':systemId/actions')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'List actions for a system (Agents receive enabled actions only)' })
  listActions(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
  ): Promise<ActionDefinitionDto[]> {
    return this.actionsService.list(workspace.id, systemId, workspace.role);
  }

  @Post(':systemId/actions')
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Manually create an Action Definition' })
  createAction(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
    @Body() dto: CreateActionDefinitionDto,
    @Req() req: Request,
  ): Promise<ActionDefinitionDto> {
    return this.actionsService.create(
      workspace.id,
      systemId,
      user.id,
      dto,
      extractRequestCorrelationId(req),
    );
  }

  @Patch(':systemId/actions/:actionId')
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Update an Action Definition' })
  updateAction(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
    @Param('actionId', ParseUUIDPipe) actionId: string,
    @Body() dto: UpdateActionDefinitionDto,
    @Req() req: Request,
  ): Promise<ActionDefinitionDto> {
    return this.actionsService.update(
      workspace.id,
      systemId,
      actionId,
      user.id,
      dto,
      extractRequestCorrelationId(req),
    );
  }

  @Delete(':systemId/actions/:actionId')
  @HttpCode(204)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Delete an Action Definition' })
  deleteAction(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
    @Param('actionId', ParseUUIDPipe) actionId: string,
    @Req() req: Request,
  ): Promise<void> {
    return this.actionsService.remove(
      workspace.id,
      systemId,
      actionId,
      user.id,
      extractRequestCorrelationId(req),
    );
  }

  @Post(':systemId/actions/import-openapi')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({
    summary: 'Import OpenAPI 3.0/3.1 JSON/YAML or Postman v2.x JSON (all actions start disabled)',
  })
  importOpenApi(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
    @Body() dto: ImportOpenApiDto,
    @Req() req: Request,
  ): Promise<ImportOpenApiResultDto> {
    return this.actionsService.importOpenApi(
      workspace.id,
      systemId,
      user.id,
      dto,
      extractRequestCorrelationId(req),
    );
  }

  @Post(':systemId/actions/discovery/preview')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiSecurity('csrf-header')
  @ApiOperation({
    summary: 'Parse and preview actions from cURL, Swagger URL, OpenAPI, Postman, or Chrome HAR',
  })
  previewActionDiscovery(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
    @Body() dto: PreviewActionDiscoveryDto,
  ): Promise<PreviewActionDiscoveryResultDto> {
    return this.discoveryService.preview(workspace.id, systemId, dto);
  }

  @Post(':systemId/actions/discovery/enrich')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiSecurity('csrf-header')
  @ApiOperation({
    summary: 'Generate clear Arabic/English labels and descriptions for discovered action drafts',
  })
  enrichDiscoveredActions(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
    @Body() dto: EnrichDiscoveredActionsDto,
    @Req() req: Request,
  ): Promise<EnrichDiscoveredActionsResultDto> {
    return this.discoveryService.enrichDrafts(
      workspace.id,
      systemId,
      user.id,
      dto,
      extractRequestCorrelationId(req),
    );
  }

  @Post(':systemId/actions/discovery/commit')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({
    summary:
      'Commit selected discovered actions with Safe Merge semantics (new actions start disabled)',
  })
  commitDiscoveredActions(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
    @Body() dto: CommitDiscoveredActionsDto,
    @Req() req: Request,
  ): Promise<CommitDiscoveredActionsResultDto> {
    return this.discoveryService.commit(
      workspace.id,
      systemId,
      user.id,
      dto,
      extractRequestCorrelationId(req),
    );
  }

  @Post(':systemId/actions/bulk-toggle')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Bulk enable or disable actions by IDs or risk tier' })
  bulkToggleActions(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
    @Body() dto: BulkToggleActionsDto,
    @Req() req: Request,
  ): Promise<BulkToggleActionsResultDto> {
    return this.actionsService.bulkToggle(
      workspace.id,
      systemId,
      user.id,
      dto,
      extractRequestCorrelationId(req),
    );
  }

  @Post(':systemId/actions/:actionId/dry-run')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({
    summary:
      'Simulate resolved HTTP request, policy decision, and allowlist redaction without egress',
  })
  dryRunAction(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
    @Param('actionId', ParseUUIDPipe) actionId: string,
    @Body() dto: DryRunActionDto,
  ): Promise<DryRunActionResultDto> {
    return this.actionsService.dryRunAction(workspace.id, systemId, actionId, dto);
  }

  @Get(':systemId/audit')
  @Roles(...ALL_ROLES)
  @ApiOperation({
    summary: 'Read Copilot execution audit summary and recent activity for a system',
  })
  getSystemAudit(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Param('systemId', ParseUUIDPipe) systemId: string,
  ): Promise<SystemAuditSummaryDto> {
    return this.actionsService.getSystemAuditSummary(workspace.id, systemId);
  }
}
