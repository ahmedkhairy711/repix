import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ACTION_DEFINITION_LIMIT_PER_SYSTEM,
  ActionDefinitionDto,
  AuthErrorCode,
  BulkToggleActionsInput,
  BulkToggleActionsResultDto,
  CreateActionDefinitionInput,
  DryRunActionInput,
  DryRunActionResultDto,
  ImportOpenApiInput,
  ImportOpenApiResultDto,
  SystemAuditSummaryDto,
  TenantRole,
  UpdateActionDefinitionInput,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AuditOutcome, type ActionDefinition } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { evaluateTenantSubscription } from '../tenants/tenant-entitlements.policy.js';
import {
  buildCreateActionData,
  buildSystemAuditSummary,
  buildUpdateActionData,
  evaluateDryRunAction,
  toActionDefinitionDto,
  toNullableJsonInput,
  toPrismaJsonValue,
} from './action-definition-helpers.js';
import { OpenApiImportError, parseOpenApiSpecToActions } from './openapi-importer.js';

export { toActionDefinitionDto };

@Injectable()
export class ActionDefinitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private async ensureSystemOwned(tenantId: string, systemId: string): Promise<void> {
    const found = await this.prisma.externalSystem.findFirst({
      where: { id: systemId, tenantId },
      select: { id: true },
    });
    if (!found) {
      throw new NotFoundException({
        code: AuthErrorCode.ExternalSystemNotFound,
        message: 'External system not found',
      });
    }
  }

  async list(tenantId: string, systemId: string, role: TenantRole): Promise<ActionDefinitionDto[]> {
    await this.ensureSystemOwned(tenantId, systemId);
    const enabledOnly = role === TenantRole.Agent;
    const rows = await this.prisma.actionDefinition.findMany({
      where: { tenantId, systemId, ...(enabledOnly ? { isEnabled: true } : {}) },
      orderBy: [{ isEnabled: 'desc' }, { slug: 'asc' }],
    });
    return rows.map((row) => toActionDefinitionDto(row));
  }

  async listEnabledForRuntime(tenantId: string, systemId: string): Promise<ActionDefinitionDto[]> {
    const rows = await this.prisma.actionDefinition.findMany({
      where: { tenantId, systemId, isEnabled: true },
      orderBy: [{ slug: 'asc' }],
    });
    return rows.map((row) => toActionDefinitionDto(row));
  }

  async create(
    tenantId: string,
    systemId: string,
    actorUserId: string,
    input: CreateActionDefinitionInput,
    requestId?: string | null,
  ): Promise<ActionDefinitionDto> {
    await this.ensureSystemOwned(tenantId, systemId);

    const slug = input.slug.trim().toLowerCase();
    const [count, existingSlug, tenant] = await Promise.all([
      this.prisma.actionDefinition.count({ where: { tenantId, systemId } }),
      this.prisma.actionDefinition.findUnique({
        where: { tenantId_systemId_slug: { tenantId, systemId, slug } },
        select: { id: true },
      }),
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { status: true, planTier: true, trialEndsAt: true, statusReason: true },
      }),
    ]);

    const maxActions = Math.min(
      ACTION_DEFINITION_LIMIT_PER_SYSTEM,
      evaluateTenantSubscription(
        tenant ?? { status: 'active', planTier: 'trial', trialEndsAt: null, statusReason: null },
      ).entitlements.maxActions,
    );
    if (count >= maxActions) {
      throw new ConflictException({
        code: AuthErrorCode.ActionDefinitionLimitReached,
        message: `Workspace plan allows up to ${String(maxActions)} actions`,
      });
    }
    if (existingSlug) {
      throw new ConflictException({
        code: AuthErrorCode.ActionDefinitionSlugTaken,
        message: `Action slug "${slug}" already exists on this system`,
      });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.actionDefinition.create({
        data: buildCreateActionData({ tenantId, systemId, slug, actorUserId, input }),
      });

      await this.auditService.record(
        {
          action: AuditAction.ActionDefinitionCreated,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'action_definition',
          targetId: row.id,
          requestId,
          metadata: { slug: row.slug, riskTier: row.riskTier, isEnabled: row.isEnabled },
        },
        tx,
      );

      return row;
    });

    return toActionDefinitionDto(created);
  }

  async update(
    tenantId: string,
    systemId: string,
    actionId: string,
    actorUserId: string,
    input: UpdateActionDefinitionInput,
    requestId?: string | null,
  ): Promise<ActionDefinitionDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.actionDefinition.findFirst({
        where: { id: actionId, tenantId, systemId },
      });
      if (!existing) {
        throw new NotFoundException({
          code: AuthErrorCode.ActionDefinitionNotFound,
          message: 'Action definition not found',
        });
      }
      if (existing.version !== input.expectedVersion) {
        throw new ConflictException({
          code: AuthErrorCode.ActionDefinitionVersionConflict,
          message: 'Action definition was modified by another request',
        });
      }

      const updated = await tx.actionDefinition.update({
        where: { id: existing.id, version: existing.version },
        data: buildUpdateActionData(existing, input, actorUserId),
      });

      await this.auditService.record(
        {
          action: AuditAction.ActionDefinitionUpdated,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'action_definition',
          targetId: updated.id,
          requestId,
          metadata: {
            slug: updated.slug,
            riskTier: updated.riskTier,
            isEnabled: updated.isEnabled,
          },
        },
        tx,
      );

      return toActionDefinitionDto(updated);
    });
  }

  async remove(
    tenantId: string,
    systemId: string,
    actionId: string,
    actorUserId: string,
    requestId?: string | null,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.actionDefinition.findFirst({
        where: { id: actionId, tenantId, systemId },
      });
      if (!existing) {
        throw new NotFoundException({
          code: AuthErrorCode.ActionDefinitionNotFound,
          message: 'Action definition not found',
        });
      }

      await tx.actionDefinition.delete({ where: { id: existing.id } });
      await this.auditService.record(
        {
          action: AuditAction.ActionDefinitionDeleted,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'action_definition',
          targetId: existing.id,
          requestId,
          metadata: { slug: existing.slug },
        },
        tx,
      );
    });
  }

  async importOpenApi(
    tenantId: string,
    systemId: string,
    actorUserId: string,
    input: ImportOpenApiInput,
    requestId?: string | null,
  ): Promise<ImportOpenApiResultDto> {
    await this.ensureSystemOwned(tenantId, systemId);

    let parsed;
    try {
      parsed = parseOpenApiSpecToActions(input.specContent);
    } catch (error: unknown) {
      throw new BadRequestException({
        code: AuthErrorCode.OpenApiImportInvalid,
        message: error instanceof OpenApiImportError ? error.message : 'Invalid OpenAPI document',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.actionDefinition.findMany({
        where: { tenantId, systemId },
        select: { slug: true },
      });
      const existingSlugs = new Set(existing.map((e) => e.slug));
      const toCreate = parsed.filter((item) => !existingSlugs.has(item.slug));
      const skippedCount = parsed.length - toCreate.length;

      if (existing.length + toCreate.length > ACTION_DEFINITION_LIMIT_PER_SYSTEM) {
        throw new ConflictException({
          code: AuthErrorCode.ActionDefinitionLimitReached,
          message: `Importing ${toCreate.length} actions would exceed the ${ACTION_DEFINITION_LIMIT_PER_SYSTEM} action limit`,
        });
      }

      const createdRows: ActionDefinition[] = [];
      for (const item of toCreate) {
        // Sequential inserts preserve deterministic order inside transaction
        // oxlint-disable-next-line eslint/no-await-in-loop
        const row = await tx.actionDefinition.create({
          data: {
            tenantId,
            systemId,
            slug: item.slug,
            displayNameAr: item.displayNameAr,
            displayNameEn: item.displayNameEn,
            description: item.description,
            httpMethod: item.httpMethod,
            pathTemplate: item.pathTemplate,
            inputSchemaJson: toPrismaJsonValue(item.inputSchemaJson),
            requestMappingJson: toNullableJsonInput(item.requestMappingJson),
            outputAllowlist: [],
            riskTier: item.riskTier,
            requiredRoles: [],
            requiredPermissions: [],
            isEnabled: false,
            updatedByUserId: actorUserId,
          },
        });
        createdRows.push(row);
      }

      await this.auditService.record(
        {
          action: AuditAction.ActionDefinitionOpenApiImported,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'external_system',
          targetId: systemId,
          requestId,
          metadata: { importedCount: createdRows.length, skippedCount },
        },
        tx,
      );

      return {
        importedCount: createdRows.length,
        skippedCount,
        actions: createdRows.map((row) => toActionDefinitionDto(row)),
      };
    });
  }

  async bulkToggle(
    tenantId: string,
    systemId: string,
    actorUserId: string,
    input: BulkToggleActionsInput,
    requestId: string | null,
  ): Promise<BulkToggleActionsResultDto> {
    await this.ensureSystemOwned(tenantId, systemId);
    if ((!input.actionIds || input.actionIds.length === 0) && !input.tierFilter) {
      throw new BadRequestException({
        code: AuthErrorCode.ValidationError,
        message: 'Provide either actionIds or tierFilter for bulk toggle',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const result = await tx.actionDefinition.updateMany({
        where: {
          tenantId,
          systemId,
          ...(input.actionIds && input.actionIds.length > 0 ? { id: { in: input.actionIds } } : {}),
          ...(input.tierFilter ? { riskTier: input.tierFilter } : {}),
        },
        data: {
          isEnabled: input.isEnabled,
          updatedByUserId: actorUserId,
          version: { increment: 1 },
        },
      });

      await this.auditService.record(
        {
          action: AuditAction.ActionDefinitionUpdated,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'external_system',
          targetId: systemId,
          requestId,
          metadata: {
            bulkToggle: true,
            isEnabled: input.isEnabled,
            tierFilter: input.tierFilter ?? null,
            updatedCount: result.count,
          },
        },
        tx,
      );

      return { updatedCount: result.count };
    });
  }

  async getSystemAuditSummary(tenantId: string, systemId: string): Promise<SystemAuditSummaryDto> {
    await this.ensureSystemOwned(tenantId, systemId);

    const [allMetrics, recentRows] = await Promise.all([
      this.prisma.actionExecution.findMany({
        where: { tenantId, systemId },
        select: {
          status: true,
          durationMs: true,
          action: { select: { slug: true, displayNameAr: true, displayNameEn: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 1000,
      }),
      this.prisma.actionExecution.findMany({
        where: { tenantId, systemId },
        include: {
          action: {
            select: { slug: true, displayNameAr: true, displayNameEn: true, riskTier: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);

    return buildSystemAuditSummary(allMetrics, recentRows);
  }

  async dryRunAction(
    tenantId: string,
    systemId: string,
    actionId: string,
    input: DryRunActionInput,
  ): Promise<DryRunActionResultDto> {
    await this.ensureSystemOwned(tenantId, systemId);
    const row = await this.prisma.actionDefinition.findFirst({
      where: { id: actionId, tenantId, systemId },
      include: {
        policyRules: {
          where: { isEnabled: true },
          orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });
    if (!row) {
      throw new NotFoundException({
        code: AuthErrorCode.ActionDefinitionNotFound,
        message: 'Action definition not found',
      });
    }

    return evaluateDryRunAction(row, input);
  }
}
