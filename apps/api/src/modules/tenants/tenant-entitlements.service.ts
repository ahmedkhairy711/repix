import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import {
  AuthErrorCode,
  WorkspaceAccessState,
  type WorkspaceEntitlementsDto,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { evaluateTenantSubscription } from './tenant-entitlements.policy.js';

@Injectable()
export class TenantEntitlementsService {
  constructor(private readonly prisma: PrismaService) {}

  async getLimitsForTenant(tenantId: string): Promise<WorkspaceEntitlementsDto> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { status: true, planTier: true, trialEndsAt: true, statusReason: true },
    });
    const snapshot = evaluateTenantSubscription(
      tenant ?? { status: 'active', planTier: 'trial', trialEndsAt: null, statusReason: null },
    );
    return snapshot.entitlements;
  }

  async assertTenantAllowsExecution(tenantId: string): Promise<void> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { status: true, planTier: true, trialEndsAt: true, statusReason: true },
    });
    if (!tenant) {
      throw new ForbiddenException({
        code: AuthErrorCode.TenantAccessDenied,
        message: 'Workspace not found.',
      });
    }
    const snapshot = evaluateTenantSubscription(tenant);
    if (snapshot.accessState === WorkspaceAccessState.Suspended) {
      throw new ForbiddenException({
        code: AuthErrorCode.WorkspaceSuspended,
        message: snapshot.statusReason ?? 'This workspace is currently suspended.',
      });
    }
    if (snapshot.accessState === WorkspaceAccessState.TrialExpired) {
      throw new ForbiddenException({
        code: AuthErrorCode.TrialExpired,
        message: 'The workspace trial period has expired. Please upgrade to continue.',
      });
    }
  }

  async assertWithinExternalSystemLimit(tenantId: string, currentCount: number): Promise<void> {
    const limits = await this.getLimitsForTenant(tenantId);
    if (currentCount >= limits.maxExternalSystems) {
      throw new ConflictException({
        code: AuthErrorCode.ExternalSystemLimitReached,
        message: `Workspace plan allows up to ${String(limits.maxExternalSystems)} external systems.`,
      });
    }
  }

  async assertWithinActionLimit(
    tenantId: string,
    currentCount: number,
    incomingCount = 1,
  ): Promise<void> {
    const limits = await this.getLimitsForTenant(tenantId);
    if (currentCount + incomingCount > limits.maxActions) {
      throw new ConflictException({
        code: AuthErrorCode.ActionDefinitionLimitReached,
        message: `Workspace plan allows up to ${String(limits.maxActions)} actions.`,
      });
    }
  }

  async assertWithinKnowledgeLimit(tenantId: string, currentCount: number): Promise<void> {
    const limits = await this.getLimitsForTenant(tenantId);
    if (currentCount >= limits.maxKnowledgeEntries) {
      throw new ConflictException({
        code: AuthErrorCode.KnowledgeLimitReached,
        message: `Workspace plan allows up to ${String(limits.maxKnowledgeEntries)} knowledge entries.`,
      });
    }
  }

  async assertWithinMemberLimit(tenantId: string, currentCount: number): Promise<void> {
    const limits = await this.getLimitsForTenant(tenantId);
    if (currentCount >= limits.maxMembers) {
      throw new ConflictException({
        code: AuthErrorCode.MemberLimitReached,
        message: `Workspace plan allows up to ${String(limits.maxMembers)} team members.`,
      });
    }
  }
}
