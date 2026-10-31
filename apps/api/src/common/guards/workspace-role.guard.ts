import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthErrorCode } from '@repix/contracts';
import type { TenantRole } from '@repix/contracts';
import type { IncomingHttpHeaders } from 'node:http';
import type { Request } from 'express';
import { AuditAction, AuditService } from '../../modules/audit/audit.service.js';
import { getRequestSession, getRequestWorkspace } from '../decorators/auth.decorators.js';
import { ROLES_KEY } from '../decorators/roles.decorator.js';

export interface RoleGuardRequest {
  headers: IncomingHttpHeaders;
  id?: unknown;
}

function resolveCorrelationId(req: RoleGuardRequest): string | null {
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
export class WorkspaceRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<TenantRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    return this.verifyRoles(req, requiredRoles);
  }

  async verifyRoles(req: RoleGuardRequest, requiredRoles: TenantRole[]): Promise<boolean> {
    if (requiredRoles.length === 0) {
      return true;
    }

    const workspace = getRequestWorkspace(req);
    const session = getRequestSession(req);
    const requestId = resolveCorrelationId(req);

    if (!workspace || !requiredRoles.includes(workspace.role)) {
      await this.auditService.record({
        action: AuditAction.WorkspaceRoleDenied,
        outcome: 'denied',
        tenantId: workspace ? workspace.id : null,
        actorUserId: session ? session.user.id : null,
        targetType: 'workspace',
        targetId: workspace ? workspace.id : null,
        requestId,
        metadata: {
          actualRole: workspace ? workspace.role : null,
          requiredRoles,
        },
      });
      throw new ForbiddenException({
        code: AuthErrorCode.InsufficientRole,
        message: 'Your workspace role does not permit this action.',
      });
    }

    return true;
  }
}
