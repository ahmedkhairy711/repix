import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthErrorCode } from '@repix/contracts';
import type { SessionStateDto, WorkspaceSummaryDto } from '@repix/contracts';
import {
  hashPassword,
  verifyAgainstDummyPassword,
  verifyPassword,
} from '../../common/crypto/crypto.util.js';
import type { AuthenticatedSessionContext } from '../../common/decorators/auth.decorators.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { MembershipsService } from '../memberships/memberships.service.js';
import { TenantsService } from '../tenants/tenants.service.js';
import { UsersService } from '../users/users.service.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import { SessionsService } from './sessions.service.js';

export interface RequestClientMeta {
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export interface AuthSessionResult {
  state: SessionStateDto;
  rawSessionToken: string;
}

const INVALID_CREDENTIALS_PAYLOAD = {
  code: AuthErrorCode.InvalidCredentials,
  message: 'Invalid email or password.',
} as const;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly membershipsService: MembershipsService,
    private readonly tenantsService: TenantsService,
    private readonly sessionsService: SessionsService,
    private readonly auditService: AuditService,
  ) {}

  async register(dto: RegisterDto, meta: RequestClientMeta): Promise<AuthSessionResult> {
    const preferredLanguage = dto.preferredLanguage ?? 'ar';
    const passwordHash = await hashPassword(dto.password);

    return this.prisma.$transaction(async (tx) => {
      const user = await this.usersService.createUser(
        {
          email: dto.email,
          fullName: dto.fullName,
          passwordHash,
          preferredLanguage,
        },
        tx,
      );

      let activeWorkspace: WorkspaceSummaryDto | null = null;
      if (dto.workspace) {
        activeWorkspace = await this.tenantsService.createWorkspaceInTx(tx, {
          userId: user.id,
          dto: dto.workspace,
          fallbackLanguage: preferredLanguage,
          requestId: meta.requestId,
        });
      }

      await this.auditService.record(
        {
          action: AuditAction.AuthRegistered,
          outcome: 'success',
          tenantId: activeWorkspace ? activeWorkspace.id : null,
          actorUserId: user.id,
          targetType: 'user',
          targetId: user.id,
          requestId: meta.requestId,
        },
        tx,
      );

      const createdSession = await this.sessionsService.createSession(
        {
          userId: user.id,
          activeTenantId: activeWorkspace ? activeWorkspace.id : null,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );

      return {
        rawSessionToken: createdSession.rawToken,
        state: {
          user: {
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            preferredLanguage: user.preferredLanguage,
          },
          activeWorkspace,
          workspaces: activeWorkspace ? [activeWorkspace] : [],
        },
      };
    });
  }

  async login(dto: LoginDto, meta: RequestClientMeta): Promise<AuthSessionResult> {
    const user = await this.usersService.findByEmail(dto.email);

    if (!user || user.status !== 'active') {
      await verifyAgainstDummyPassword(dto.password);
      await this.auditService.record({
        action: AuditAction.AuthLoginFailed,
        outcome: 'denied',
        actorUserId: user ? user.id : null,
        targetType: 'user',
        targetId: user ? user.id : null,
        requestId: meta.requestId,
        metadata: { reason: user ? 'account_suspended' : 'unknown_account' },
      });
      throw new UnauthorizedException(INVALID_CREDENTIALS_PAYLOAD);
    }

    const passwordMatches = await verifyPassword(dto.password, user.passwordHash);
    if (!passwordMatches) {
      await this.auditService.record({
        action: AuditAction.AuthLoginFailed,
        outcome: 'denied',
        actorUserId: user.id,
        targetType: 'user',
        targetId: user.id,
        requestId: meta.requestId,
        metadata: { reason: 'password_mismatch' },
      });
      throw new UnauthorizedException(INVALID_CREDENTIALS_PAYLOAD);
    }

    const workspaces = await this.membershipsService.listActiveWorkspaceSummariesForUser(user.id);
    const activeWorkspace = workspaces[0] ?? null;

    const createdSession = await this.prisma.$transaction(async (tx) => {
      await this.usersService.updateLastSignedInAt(user.id, tx);

      const session = await this.sessionsService.createSession(
        {
          userId: user.id,
          activeTenantId: activeWorkspace ? activeWorkspace.id : null,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );

      await this.auditService.record(
        {
          action: AuditAction.AuthLoginSucceeded,
          outcome: 'success',
          tenantId: activeWorkspace ? activeWorkspace.id : null,
          actorUserId: user.id,
          targetType: 'session',
          targetId: session.session.id,
          requestId: meta.requestId,
        },
        tx,
      );

      return session;
    });

    return {
      rawSessionToken: createdSession.rawToken,
      state: {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          preferredLanguage: user.preferredLanguage,
        },
        activeWorkspace,
        workspaces,
      },
    };
  }

  async logout(session: AuthenticatedSessionContext, requestId: string | null): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.sessionsService.revokeSession(session.sessionId, tx);
      await this.auditService.record(
        {
          action: AuditAction.AuthLoggedOut,
          outcome: 'success',
          tenantId: session.activeTenantId,
          actorUserId: session.user.id,
          targetType: 'session',
          targetId: session.sessionId,
          requestId,
        },
        tx,
      );
    });
  }

  async getSessionState(session: AuthenticatedSessionContext): Promise<SessionStateDto> {
    const workspaces = await this.membershipsService.listActiveWorkspaceSummariesForUser(
      session.user.id,
    );
    const activeWorkspace = session.activeTenantId
      ? (workspaces.find((ws) => ws.id === session.activeTenantId) ?? null)
      : null;

    if (session.activeTenantId && !activeWorkspace) {
      await this.sessionsService.setActiveWorkspace(session.sessionId, null);
    }

    return {
      user: session.user,
      activeWorkspace,
      workspaces,
    };
  }
}
