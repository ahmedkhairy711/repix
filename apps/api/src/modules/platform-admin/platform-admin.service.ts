import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AuthErrorCode,
  type PlatformAdminWorkspaceDto,
  type PlatformAdminWorkspaceListResponseDto,
  type UpdateTenantSubscriptionInput,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import {
  computeExtendedTrialDate,
  evaluateTenantSubscription,
} from '../tenants/tenant-entitlements.policy.js';

function currentUtcMonthStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

function readNumberProp(obj: unknown, key: string): number {
  if (typeof obj !== 'object' || obj === null) {
    return 0;
  }
  const value: unknown = Reflect.get(obj, key);
  return typeof value === 'number' ? value : 0;
}

function readTenantCounts(tenant: object, aiRequestsThisMonth: number) {
  const counts: unknown = Reflect.get(tenant, '_count');
  return {
    members: readNumberProp(counts, 'members'),
    externalSystems: readNumberProp(counts, 'externalSystems'),
    actions: readNumberProp(counts, 'actionDefinitions'),
    knowledgeEntries: readNumberProp(counts, 'knowledgeEntries'),
    aiRequestsThisMonth,
  };
}

@Injectable()
export class PlatformAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listWorkspaces(rawSearch?: string): Promise<PlatformAdminWorkspaceListResponseDto> {
    const query = rawSearch?.trim() ?? '';
    const monthStart = currentUtcMonthStart();

    const [tenants, aiUsageCounts] = await Promise.all([
      this.prisma.tenant.findMany({
        ...(query.length > 0
          ? {
              where: {
                OR: [
                  { name: { contains: query, mode: 'insensitive' } },
                  { slug: { contains: query, mode: 'insensitive' } },
                  {
                    members: {
                      some: {
                        role: 'owner',
                        user: { email: { contains: query, mode: 'insensitive' } },
                      },
                    },
                  },
                ],
              },
            }
          : {}),
        include: {
          members: {
            where: { role: 'owner', status: 'active' },
            include: { user: { select: { email: true, fullName: true } } },
            orderBy: { createdAt: 'asc' },
            take: 1,
          },
          _count: {
            select: {
              members: { where: { status: 'active' } },
              externalSystems: true,
              actionDefinitions: true,
              knowledgeEntries: { where: { state: { not: 'archived' } } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.aiUsageEvent.groupBy({
        by: ['tenantId'],
        where: { createdAt: { gte: monthStart } },
        _count: { _all: true },
      }),
    ]);

    const aiCountByTenant = new Map(
      aiUsageCounts.map((row) => [
        row.tenantId,
        readNumberProp(Reflect.get(row, '_count'), '_all'),
      ]),
    );

    const items: PlatformAdminWorkspaceDto[] = tenants.map((tenant) => {
      const owner = tenant.members[0]?.user ?? null;
      const snapshot = evaluateTenantSubscription({
        status: tenant.status,
        planTier: tenant.planTier,
        trialEndsAt: tenant.trialEndsAt,
        statusReason: tenant.statusReason,
      });

      return {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        defaultLanguage: tenant.defaultLanguage,
        ownerEmail: owner?.email ?? null,
        ownerName: owner?.fullName ?? null,
        status: snapshot.status,
        planTier: snapshot.planTier,
        trialEndsAt: snapshot.trialEndsAt,
        statusReason: snapshot.statusReason,
        accessState: snapshot.accessState,
        daysRemaining: snapshot.daysRemaining,
        createdAt: tenant.createdAt.toISOString(),
        counts: readTenantCounts(tenant, aiCountByTenant.get(tenant.id) ?? 0),
      };
    });

    return { items };
  }

  async updateTenantSubscription(params: {
    workspaceId: string;
    actorUserId: string;
    input: UpdateTenantSubscriptionInput;
    requestId: string | null;
  }): Promise<PlatformAdminWorkspaceDto> {
    const existing = await this.prisma.tenant.findUnique({
      where: { id: params.workspaceId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: AuthErrorCode.TenantAccessDenied,
        message: 'Workspace not found.',
      });
    }

    const nextTrialEndsAt =
      params.input.extendTrialDays !== undefined
        ? computeExtendedTrialDate(existing.trialEndsAt, params.input.extendTrialDays)
        : params.input.trialEndsAt !== undefined
          ? params.input.trialEndsAt === null
            ? null
            : new Date(params.input.trialEndsAt)
          : existing.trialEndsAt;

    const nextStatusReason =
      params.input.statusReason !== undefined
        ? params.input.statusReason?.trim() || null
        : params.input.status === 'active'
          ? null
          : existing.statusReason;

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.tenant.update({
        where: { id: params.workspaceId },
        data: {
          ...(params.input.planTier !== undefined ? { planTier: params.input.planTier } : {}),
          ...(params.input.status !== undefined ? { status: params.input.status } : {}),
          trialEndsAt: nextTrialEndsAt,
          statusReason: nextStatusReason,
        },
        include: {
          members: {
            where: { role: 'owner', status: 'active' },
            include: { user: { select: { email: true, fullName: true } } },
            orderBy: { createdAt: 'asc' },
            take: 1,
          },
          _count: {
            select: {
              members: { where: { status: 'active' } },
              externalSystems: true,
              actionDefinitions: true,
              knowledgeEntries: { where: { state: { not: 'archived' } } },
            },
          },
        },
      });

      await this.auditService.record(
        {
          action: AuditAction.PlatformTenantUpdated,
          outcome: 'success',
          tenantId: row.id,
          actorUserId: params.actorUserId,
          targetType: 'workspace',
          targetId: row.id,
          requestId: params.requestId,
          metadata: {
            previousPlanTier: existing.planTier,
            nextPlanTier: row.planTier,
            previousStatus: existing.status,
            nextStatus: row.status,
            nextTrialEndsAt: row.trialEndsAt ? row.trialEndsAt.toISOString() : null,
            statusReason: row.statusReason,
          },
        },
        tx,
      );

      return row;
    });

    const aiRequestsThisMonth = await this.prisma.aiUsageEvent.count({
      where: { tenantId: updated.id, createdAt: { gte: currentUtcMonthStart() } },
    });

    const owner = updated.members[0]?.user ?? null;
    const snapshot = evaluateTenantSubscription({
      status: updated.status,
      planTier: updated.planTier,
      trialEndsAt: updated.trialEndsAt,
      statusReason: updated.statusReason,
    });

    return {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      defaultLanguage: updated.defaultLanguage,
      ownerEmail: owner?.email ?? null,
      ownerName: owner?.fullName ?? null,
      status: snapshot.status,
      planTier: snapshot.planTier,
      trialEndsAt: snapshot.trialEndsAt,
      statusReason: snapshot.statusReason,
      accessState: snapshot.accessState,
      daysRemaining: snapshot.daysRemaining,
      createdAt: updated.createdAt.toISOString(),
      counts: readTenantCounts(updated, aiRequestsThisMonth),
    };
  }
}
