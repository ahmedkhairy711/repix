import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LanguageCode, OAuthLoginErrorCode } from '@repix/contracts';
import type {
  LanguageCode as LanguageCodeType,
  OAuthLoginErrorCode as OAuthLoginErrorCodeType,
  SessionStateDto,
} from '@repix/contracts';
import {
  generateOpaqueToken,
  generatePkcePair,
  sanitizeRelativeReturnTo,
  signOAuthStateCookie,
  verifyOAuthStateCookie,
} from '../../common/crypto/crypto.util.js';
import type { AuthenticatedSessionContext } from '../../common/decorators/auth.decorators.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Env } from '../../config/env.validation.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { MembershipsService } from '../memberships/memberships.service.js';
import { isPlatformAdminEmail } from '../tenants/tenant-entitlements.policy.js';
import { UsersService } from '../users/users.service.js';
import { GOOGLE_OAUTH_CLIENT } from './google/google-oauth.client.js';
import type { GoogleOAuthClient, GoogleVerifiedIdentity } from './google/google-oauth.client.js';
import { SessionsService } from './sessions.service.js';

export const OAUTH_STATE_COOKIE_NAME = 'repix_oauth_state';
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export interface RequestClientMeta {
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export interface GoogleOAuthStartResult {
  redirectUrl: string;
  stateCookieValue: string | null;
}

export interface GoogleOAuthCallbackInput {
  code?: string | undefined;
  state?: string | undefined;
  error?: string | undefined;
  signedStateCookie?: string | null | undefined;
}

export interface GoogleOAuthCallbackResult {
  redirectUrl: string;
  rawSessionToken: string | null;
}

function buildLoginErrorUrl(webAppUrl: string, errorCode: OAuthLoginErrorCodeType): string {
  const url = new URL('/login', webAppUrl);
  url.searchParams.set('error', errorCode);
  return url.toString();
}

function buildWebRedirectUrl(webAppUrl: string, pathname: string): string {
  return new URL(pathname, webAppUrl).toString();
}

export function parsePreferredLanguage(raw: unknown): LanguageCodeType {
  return raw === LanguageCode.English ? LanguageCode.English : LanguageCode.Arabic;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly webAppUrl: string;
  private readonly oauthStateSecret: string;
  private readonly platformAdminEmails: string[];

  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly membershipsService: MembershipsService,
    private readonly sessionsService: SessionsService,
    private readonly auditService: AuditService,
    @Inject(GOOGLE_OAUTH_CLIENT) private readonly googleOAuthClient: GoogleOAuthClient,
    configService: ConfigService<Env, true>,
  ) {
    this.webAppUrl = configService.get('WEB_APP_URL', { infer: true });
    this.oauthStateSecret = configService.get('OAUTH_STATE_SECRET', { infer: true });
    this.platformAdminEmails = configService.get('PLATFORM_ADMIN_EMAILS', { infer: true });
  }

  startGoogleOAuth(
    preferredLanguage: LanguageCodeType,
    rawReturnTo?: string,
  ): GoogleOAuthStartResult {
    if (!this.googleOAuthClient.isConfigured()) {
      return {
        redirectUrl: buildLoginErrorUrl(this.webAppUrl, OAuthLoginErrorCode.NotConfigured),
        stateCookieValue: null,
      };
    }

    const state = generateOpaqueToken();
    const { codeVerifier, codeChallenge } = generatePkcePair();
    const stateCookieValue = signOAuthStateCookie(
      {
        state,
        codeVerifier,
        preferredLanguage,
        returnTo: sanitizeRelativeReturnTo(rawReturnTo),
        expiresAtMs: Date.now() + OAUTH_STATE_TTL_MS,
      },
      this.oauthStateSecret,
    );

    const redirectUrl = this.googleOAuthClient.buildAuthorizationUrl({
      state,
      codeChallenge,
    });

    return {
      redirectUrl,
      stateCookieValue,
    };
  }

  async completeGoogleOAuthCallback(
    input: GoogleOAuthCallbackInput,
    meta: RequestClientMeta,
  ): Promise<GoogleOAuthCallbackResult> {
    if (typeof input.error === 'string' && input.error.trim().length > 0) {
      return {
        redirectUrl: buildLoginErrorUrl(this.webAppUrl, OAuthLoginErrorCode.Cancelled),
        rawSessionToken: null,
      };
    }

    if (!this.googleOAuthClient.isConfigured()) {
      return {
        redirectUrl: buildLoginErrorUrl(this.webAppUrl, OAuthLoginErrorCode.NotConfigured),
        rawSessionToken: null,
      };
    }

    const code = typeof input.code === 'string' ? input.code.trim() : '';
    const state = typeof input.state === 'string' ? input.state.trim() : '';
    const signedCookie =
      typeof input.signedStateCookie === 'string' ? input.signedStateCookie.trim() : '';

    if (!code || !state || !signedCookie) {
      await this.auditService.record({
        action: AuditAction.AuthGoogleCallbackRejected,
        outcome: 'denied',
        requestId: meta.requestId,
        metadata: { reason: 'missing_callback_parameters' },
      });
      return {
        redirectUrl: buildLoginErrorUrl(this.webAppUrl, OAuthLoginErrorCode.Failed),
        rawSessionToken: null,
      };
    }

    const verifiedState = verifyOAuthStateCookie(signedCookie, state, this.oauthStateSecret);
    if (!verifiedState) {
      await this.auditService.record({
        action: AuditAction.AuthGoogleCallbackRejected,
        outcome: 'denied',
        requestId: meta.requestId,
        metadata: { reason: 'invalid_or_expired_state' },
      });
      return {
        redirectUrl: buildLoginErrorUrl(this.webAppUrl, OAuthLoginErrorCode.Failed),
        rawSessionToken: null,
      };
    }

    let identity: GoogleVerifiedIdentity;
    try {
      identity = await this.googleOAuthClient.exchangeCodeForIdentity({
        code,
        codeVerifier: verifiedState.codeVerifier,
      });
    } catch (error: unknown) {
      this.logger.warn(
        {
          requestId: meta.requestId,
          errMessage: error instanceof Error ? error.message : 'unknown_oauth_exchange_error',
        },
        'Google OAuth code exchange failed',
      );
      await this.auditService.record({
        action: AuditAction.AuthGoogleCallbackRejected,
        outcome: 'failure',
        requestId: meta.requestId,
        metadata: { reason: 'provider_exchange_failed' },
      });
      return {
        redirectUrl: buildLoginErrorUrl(this.webAppUrl, OAuthLoginErrorCode.Failed),
        rawSessionToken: null,
      };
    }

    if (!identity.emailVerified) {
      await this.auditService.record({
        action: AuditAction.AuthGoogleCallbackRejected,
        outcome: 'denied',
        requestId: meta.requestId,
        metadata: { reason: 'unverified_email' },
      });
      return {
        redirectUrl: buildLoginErrorUrl(this.webAppUrl, OAuthLoginErrorCode.UnverifiedEmail),
        rawSessionToken: null,
      };
    }

    return this.prisma.$transaction(async (tx) => {
      const resolved = await this.usersService.resolveOrCreateGoogleUser(
        {
          providerAccountId: identity.providerAccountId,
          email: identity.email,
          fullName: identity.fullName,
          avatarUrl: identity.avatarUrl,
          preferredLanguage: verifiedState.preferredLanguage,
        },
        tx,
      );

      if (resolved.user.status !== 'active') {
        await this.auditService.record(
          {
            action: AuditAction.AuthGoogleCallbackRejected,
            outcome: 'denied',
            actorUserId: resolved.user.id,
            targetType: 'user',
            targetId: resolved.user.id,
            requestId: meta.requestId,
            metadata: { reason: 'account_disabled' },
          },
          tx,
        );
        return {
          redirectUrl: buildLoginErrorUrl(this.webAppUrl, OAuthLoginErrorCode.AccountDisabled),
          rawSessionToken: null,
        };
      }

      const workspaces = await this.membershipsService.listActiveWorkspaceSummariesForUser(
        resolved.user.id,
        tx,
      );
      const activeWorkspace = workspaces[0] ?? null;

      const createdSession = await this.sessionsService.createSession(
        {
          userId: resolved.user.id,
          activeTenantId: activeWorkspace ? activeWorkspace.id : null,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );

      await this.auditService.record(
        {
          action: resolved.isNewUser
            ? AuditAction.AuthGoogleRegistered
            : AuditAction.AuthGoogleLoginSucceeded,
          outcome: 'success',
          tenantId: activeWorkspace ? activeWorkspace.id : null,
          actorUserId: resolved.user.id,
          targetType: 'session',
          targetId: createdSession.session.id,
          requestId: meta.requestId,
          metadata: {
            linkedExistingAccount: resolved.linkedExistingAccount,
          },
        },
        tx,
      );

      const defaultDestination = activeWorkspace ? '/app' : '/onboarding/workspace';
      const destinationPath = verifiedState.returnTo ?? defaultDestination;
      return {
        redirectUrl: buildWebRedirectUrl(this.webAppUrl, destinationPath),
        rawSessionToken: createdSession.rawToken,
      };
    });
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
      isPlatformAdmin: isPlatformAdminEmail(session.user.email, this.platformAdminEmails),
    };
  }
}
