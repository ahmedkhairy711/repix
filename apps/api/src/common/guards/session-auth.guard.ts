import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthErrorCode } from '@repix/contracts';
import type { Request, Response } from 'express';
import { SessionsService } from '../../modules/auth/sessions.service.js';
import { IS_PUBLIC_KEY, setRequestSession } from '../decorators/auth.decorators.js';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly sessionsService: SessionsService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const rawToken = this.sessionsService.readSessionCookie(req);
    if (!rawToken) {
      throw new UnauthorizedException({
        code: AuthErrorCode.Unauthenticated,
        message: 'Authentication required.',
      });
    }

    const sessionCtx = await this.sessionsService.validateSessionToken(rawToken);
    if (!sessionCtx) {
      this.sessionsService.clearSessionCookie(res);
      throw new UnauthorizedException({
        code: AuthErrorCode.Unauthenticated,
        message: 'Session expired or invalid.',
      });
    }

    setRequestSession(req, sessionCtx);
    return true;
  }
}
