import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { AuthErrorCode } from '@repix/contracts';
import type { Request } from 'express';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Defense-in-depth CSRF protection alongside `SameSite=Lax` cookies and strict CORS:
 * every state-mutating HTTP request must carry `X-Repix-Client: web` (which
 * cross-origin HTML `<form>` posts cannot attach and cross-origin `fetch` cannot
 * send without passing a CORS preflight).
 */
@Injectable()
export class CsrfHeaderGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const method = req.method.toUpperCase();

    if (!MUTATING_METHODS.has(method)) {
      return true;
    }

    const header = req.headers['x-repix-client'];
    if (header !== 'web') {
      throw new ForbiddenException({
        code: AuthErrorCode.CsrfHeaderMissing,
        message: 'Missing or invalid X-Repix-Client header.',
      });
    }

    return true;
  }
}
