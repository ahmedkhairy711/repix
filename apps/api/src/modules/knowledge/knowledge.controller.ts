import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
  KnowledgeEntryDto,
  KnowledgeListDto,
  KnowledgePreviewDto as KnowledgePreviewResult,
  SeedSampleKnowledgeResultDto,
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
import {
  CreateKnowledgeEntryDto,
  KnowledgeActionDto,
  KnowledgePreviewDto,
  ListKnowledgeQueryDto,
  UpdateKnowledgeEntryDto,
} from './dto/knowledge.dto.js';
import { KnowledgeDemoSeederService } from './knowledge-demo-seeder.service.js';
import { KnowledgeSearchService } from './knowledge-search.service.js';
import {
  KnowledgeService,
  type KnowledgeActor,
  type KnowledgeViewer,
} from './knowledge.service.js';

const ALL_ROLES = [TenantRole.Owner, TenantRole.Admin, TenantRole.Agent] as const;
const MANAGERS = [TenantRole.Owner, TenantRole.Admin] as const;

function viewerOf(workspace: WorkspaceSummaryDto): KnowledgeViewer {
  return { role: workspace.role, timezone: workspace.timezone };
}

function actorOf(user: AuthUserDto, req: Request): KnowledgeActor {
  return { userId: user.id, requestId: extractRequestCorrelationId(req) };
}

@ApiTags('Knowledge')
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', format: 'uuid' })
@UseGuards(SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard)
@Controller('workspaces/:workspaceId/knowledge')
export class KnowledgeController {
  constructor(
    private readonly service: KnowledgeService,
    private readonly search: KnowledgeSearchService,
    private readonly demoSeeder: KnowledgeDemoSeederService,
  ) {}

  @Get()
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'List entries; Agents get approved entries only' })
  list(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Query() query: ListKnowledgeQueryDto,
  ): Promise<KnowledgeListDto> {
    return this.service.list(workspace.id, viewerOf(workspace), query);
  }

  @Post('seed-sample')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({
    summary: 'Seed 4 realistic approved sample knowledge entries when the workspace has none',
  })
  @ApiResponse({ status: 200, description: 'Sample entries created or skipped if already present' })
  @ApiResponse({ status: 403, description: 'Managers only / cross-tenant denied' })
  seedSample(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Req() req: Request,
  ): Promise<SeedSampleKnowledgeResultDto> {
    return this.demoSeeder.seedSample(workspace, actorOf(user, req), viewerOf(workspace));
  }

  @Post('preview')
  @HttpCode(200)
  @Roles(...ALL_ROLES)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Show which approved knowledge a customer question would find' })
  preview(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Body() dto: KnowledgePreviewDto,
  ): Promise<KnowledgePreviewResult> {
    return this.search.preview(workspace.id, viewerOf(workspace), dto.question);
  }

  @Get(':entryId')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Read one entry' })
  @ApiResponse({ status: 404, description: 'Missing, other workspace, or not approved for Agents' })
  get(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Param('entryId', ParseUUIDPipe) entryId: string,
  ): Promise<KnowledgeEntryDto> {
    return this.service.get(workspace.id, entryId, viewerOf(workspace));
  }

  @Post()
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Create an entry as a draft, or approve it at once' })
  @ApiResponse({ status: 409, description: 'Knowledge limit reached' })
  create(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Req() req: Request,
    @Body() dto: CreateKnowledgeEntryDto,
  ): Promise<KnowledgeEntryDto> {
    return this.service.create(workspace.id, actorOf(user, req), viewerOf(workspace), dto);
  }

  @Patch(':entryId')
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Edit a draft, or save pending changes on an approved entry' })
  @ApiResponse({ status: 409, description: 'Stale version or archived entry' })
  update(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Req() req: Request,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body() dto: UpdateKnowledgeEntryDto,
  ): Promise<KnowledgeEntryDto> {
    return this.service.update(workspace.id, entryId, actorOf(user, req), viewerOf(workspace), dto);
  }

  @Post(':entryId/approve')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Approve a draft or its pending changes' })
  approve(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Req() req: Request,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body() dto: KnowledgeActionDto,
  ): Promise<KnowledgeEntryDto> {
    return this.service.approve(
      workspace.id,
      entryId,
      actorOf(user, req),
      viewerOf(workspace),
      dto.expectedVersion,
    );
  }

  @Post(':entryId/discard-changes')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Drop pending changes and keep the approved content' })
  discardChanges(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Req() req: Request,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body() dto: KnowledgeActionDto,
  ): Promise<KnowledgeEntryDto> {
    return this.service.discardChanges(
      workspace.id,
      entryId,
      actorOf(user, req),
      viewerOf(workspace),
      dto.expectedVersion,
    );
  }

  @Post(':entryId/archive')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Take the entry out of use' })
  archive(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Req() req: Request,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body() dto: KnowledgeActionDto,
  ): Promise<KnowledgeEntryDto> {
    return this.service.archive(
      workspace.id,
      entryId,
      actorOf(user, req),
      viewerOf(workspace),
      dto.expectedVersion,
    );
  }

  @Post(':entryId/restore')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Bring an archived entry back as a draft' })
  restore(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Req() req: Request,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body() dto: KnowledgeActionDto,
  ): Promise<KnowledgeEntryDto> {
    return this.service.restore(
      workspace.id,
      entryId,
      actorOf(user, req),
      viewerOf(workspace),
      dto.expectedVersion,
    );
  }
}
