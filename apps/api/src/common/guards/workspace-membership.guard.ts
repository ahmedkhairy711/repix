import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthErrorCode, WorkspaceAccessState } from '@repix/contracts';
import type { IncomingHttpHeaders } from 'node:http';
import type { Request } from 'express';
import { AuditAction, AuditService } from '../../modules/audit/audit.service.js';
import { evaluateTenantSubscription } from '../../modules/tenants/tenant-entitlements.policy.js';
import { getRequestSession, setRequestWorkspace } from '../decorators/auth.decorators.js';
import { PrismaService } from '../prisma/prisma.service.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface WorkspaceGuardRequest {
  method?: string;
  params: Record<string, string | string[] | undefined>;
  headers: IncomingHttpHeaders;
  id?: unknown;
}

function resolveTargetWorkspaceId(
  req: WorkspaceGuardRequest,
  activeTenantId: string | null,
): string | null {
  const paramVal = req.params.workspaceId;
  if (typeof paramVal === 'string' && paramVal.trim().length > 0) {
    return paramVal.trim();
  }
  return activeTenantId;
}

function resolveCorrelationId(req: WorkspaceGuardRequest): string | null {
  if (typeof req.id === 'string' && req.id.length > 0) {
    return req.id;
  }
  const header = req.headers['x-request-id'];
  if (typeof header === 'string' && header.length > 0) {
    return header;
  }
  return null;
}

@Injectable()
export class WorkspaceMembershipGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    return this.verifyRequest(req);
  }

  async verifyRequest(req: WorkspaceGuardRequest): Promise<boolean> {
    const session = getRequestSession(req);
    if (!session) {
      throw new UnauthorizedException({
        code: AuthErrorCode.Unauthenticated,
        message: 'Authentication required.',
      });
    }

    const targetWorkspaceId = resolveTargetWorkspaceId(req, session.activeTenantId);
    const requestId = resolveCorrelationId(req);

    if (!targetWorkspaceId || !UUID_REGEX.test(targetWorkspaceId)) {
      await this.auditService.record({
        action: AuditAction.WorkspaceAccessDenied,
        outcome: 'denied',
        tenantId: null,
        actorUserId: session.user.id,
        targetType: 'workspace',
        targetId: targetWorkspaceId ? targetWorkspaceId.slice(0, 64) : null,
        requestId,
      });
      throw new ForbiddenException({
        code: AuthErrorCode.TenantAccessDenied,
        message: 'You do not have access to this workspace.',
      });
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: targetWorkspaceId },
      include: {
        members: {
          where: {
            userId: session.user.id,
            status: 'active',
          },
          take: 1,
        },
      },
    });

    const activeMembership = tenant?.members[0];
    if (!tenant || !activeMembership) {
      await this.auditService.record({
        action: AuditAction.WorkspaceAccessDenied,
        outcome: 'denied',
        tenantId: tenant ? tenant.id : null,
        actorUserId: session.user.id,
        targetType: 'workspace',
        targetId: targetWorkspaceId,
        requestId,
      });
      throw new ForbiddenException({
        code: AuthErrorCode.TenantAccessDenied,
        message: 'You do not have access to this workspace.',
      });
    }

    const subscription = evaluateTenantSubscription({
      status: tenant.status,
      planTier: tenant.planTier,
      trialEndsAt: tenant.trialEndsAt,
      statusReason: tenant.statusReason,
    });

    if (subscription.accessState === WorkspaceAccessState.Suspended) {
      await this.auditService.record({
        action: AuditAction.WorkspaceAccessDenied,
        outcome: 'denied',
        tenantId: tenant.id,
        actorUserId: session.user.id,
        targetType: 'workspace',
        targetId: targetWorkspaceId,
        requestId,
      });
      throw new ForbiddenException({
        code: AuthErrorCode.WorkspaceSuspended,
        message: subscription.statusReason ?? 'This workspace is currently suspended.',
      });
    }

    const httpMethod = (req.method ?? 'GET').toUpperCase();
    if (
      subscription.accessState === WorkspaceAccessState.TrialExpired &&
      MUTATING_METHODS.has(httpMethod)
    ) {
      await this.auditService.record({
        action: AuditAction.WorkspaceAccessDenied,
        outcome: 'denied',
        tenantId: tenant.id,
        actorUserId: session.user.id,
        targetType: 'workspace',
        targetId: targetWorkspaceId,
        requestId,
      });
      throw new ForbiddenException({
        code: AuthErrorCode.TrialExpired,
        message: 'The workspace trial period has expired. Please upgrade to continue.',
      });
    }

    setRequestWorkspace(req, {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      defaultLanguage: tenant.defaultLanguage,
      timezone: tenant.timezone,
      role: activeMembership.role,
      ...subscription,
    });

    return true;
  }
}
