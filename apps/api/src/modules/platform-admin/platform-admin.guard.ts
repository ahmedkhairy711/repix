import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthErrorCode } from '@repix/contracts';
import type { Request } from 'express';
import { getRequestSession } from '../../common/decorators/auth.decorators.js';
import type { Env } from '../../config/env.validation.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { isPlatformAdminEmail } from '../tenants/tenant-entitlements.policy.js';

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  private readonly allowlist: string[];

  constructor(
    configService: ConfigService<Env, true>,
    private readonly auditService: AuditService,
  ) {
    this.allowlist = configService.get('PLATFORM_ADMIN_EMAILS', { infer: true });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    return this.verifyRequest(req);
  }

  async verifyRequest(req: Pick<Request, 'headers'> & { id?: unknown }): Promise<boolean> {
    const session = getRequestSession(req);
    if (!session) {
      throw new UnauthorizedException({
        code: AuthErrorCode.Unauthenticated,
        message: 'Authentication required.',
      });
    }

    if (!isPlatformAdminEmail(session.user.email, this.allowlist)) {
      const headerReqId = req.headers['x-request-id'];
      const requestId =
        typeof req.id === 'string' && req.id.length > 0
          ? req.id
          : typeof headerReqId === 'string' && headerReqId.length > 0
            ? headerReqId
            : null;
      await this.auditService.record({
        action: AuditAction.PlatformAdminDenied,
        outcome: 'denied',
        tenantId: session.activeTenantId,
        actorUserId: session.user.id,
        targetType: 'platform_admin',
        requestId,
      });
      throw new ForbiddenException({
        code: AuthErrorCode.PlatformAdminRequired,
        message: 'Platform administrator access is required.',
      });
    }

    return true;
  }
}
