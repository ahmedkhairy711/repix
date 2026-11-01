import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthErrorCode } from '@repix/contracts';
import type { Request } from 'express';
import { SKIP_CSRF_KEY } from '../decorators/skip-csrf.decorator.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Defense-in-depth CSRF protection alongside `SameSite=Lax` cookies and strict CORS:
 * every state-mutating HTTP request must carry `X-Repix-Client: web` (which
 * cross-origin HTML `<form>` posts cannot attach and cross-origin `fetch` cannot
 * send without passing a CORS preflight).
 */
@Injectable()
export class CsrfHeaderGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (
      this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      return true;
    }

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
