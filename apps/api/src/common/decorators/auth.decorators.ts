import {
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthErrorCode } from '@repix/contracts';
import type { AuthUserDto, WorkspaceSummaryDto } from '@repix/contracts';
import type { Request } from 'express';

export const IS_PUBLIC_KEY = 'repix:isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export interface AuthenticatedSessionContext {
  sessionId: string;
  activeTenantId: string | null;
  user: AuthUserDto;
}

const sessionContextStore = new WeakMap<object, AuthenticatedSessionContext>();
const workspaceContextStore = new WeakMap<object, WorkspaceSummaryDto>();

export function setRequestSession(req: object, session: AuthenticatedSessionContext): void {
  sessionContextStore.set(req, session);
}

export function getRequestSession(req: object): AuthenticatedSessionContext | undefined {
  return sessionContextStore.get(req);
}

export function setRequestWorkspace(req: object, workspace: WorkspaceSummaryDto): void {
  workspaceContextStore.set(req, workspace);
}

export function getRequestWorkspace(req: object): WorkspaceSummaryDto | undefined {
  return workspaceContextStore.get(req);
}

export function extractRequestCorrelationId(req: Request): string | null {
  if (typeof req.id === 'string' && req.id.length > 0) {
    return req.id;
  }
  const header = req.headers['x-request-id'];
  if (typeof header === 'string' && header.length > 0) {
    return header;
  }
  return null;
}

export const CurrentSession = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedSessionContext => {
    const req = ctx.switchToHttp().getRequest<Request>();
    const session = getRequestSession(req);
    if (!session) {
      throw new UnauthorizedException({
        code: AuthErrorCode.Unauthenticated,
        message: 'Authentication required.',
      });
    }
    return session;
  },
);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUserDto => {
    const req = ctx.switchToHttp().getRequest<Request>();
    const session = getRequestSession(req);
    if (!session) {
      throw new UnauthorizedException({
        code: AuthErrorCode.Unauthenticated,
        message: 'Authentication required.',
      });
    }
    return session.user;
  },
);

export const CurrentWorkspace = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): WorkspaceSummaryDto => {
    const req = ctx.switchToHttp().getRequest<Request>();
    const workspace = getRequestWorkspace(req);
    if (!workspace) {
      throw new ForbiddenException({
        code: AuthErrorCode.TenantAccessDenied,
        message: 'You do not have access to this workspace.',
      });
    }
    return workspace;
  },
);
