import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { OAuthLoginErrorCode } from '@repix/contracts';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Env } from '../../config/env.validation.js';
import { AuditService } from '../audit/audit.service.js';
import { MembershipsService } from '../memberships/memberships.service.js';
import { UsersService } from '../users/users.service.js';
import { AuthService, parsePreferredLanguage } from './auth.service.js';
import {
  GOOGLE_OAUTH_CLIENT,
  type GoogleOAuthClient,
  type GoogleVerifiedIdentity,
} from './google/google-oauth.client.js';
import { SessionsService } from './sessions.service.js';

async function createAuthServiceFixture(overrides?: {
  configured?: boolean;
  identity?: GoogleVerifiedIdentity;
  throwOnExchange?: boolean;
}) {
  const configured = overrides?.configured ?? true;
  const recordAudit = vi.fn<AuditService['record']>().mockResolvedValue(undefined);

  const googleClient: GoogleOAuthClient = {
    isConfigured: () => configured,
    buildAuthorizationUrl: ({ state, codeChallenge }) =>
      `https://accounts.google.com/o/oauth2/v2/auth?state=${encodeURIComponent(state)}&code_challenge=${encodeURIComponent(codeChallenge)}`,
    exchangeCodeForIdentity: () => {
      if (overrides?.throwOnExchange) {
        return Promise.reject(new Error('Upstream token endpoint error'));
      }
      return Promise.resolve(
        overrides?.identity ?? {
          providerAccountId: 'google-sub-123',
          email: 'owner@clinic.eg',
          emailVerified: true,
          fullName: 'Noor Owner',
          avatarUrl: 'https://lh3.googleusercontent.com/a/avatar',
        },
      );
    },
  };

  const configValues: Env = {
    NODE_ENV: 'test',
    PORT: 3000,
    CORS_ORIGINS: [],
    DATABASE_URL: 'postgresql://repix:repix@localhost:5433/repix',
    DATABASE_CA_CERT: '',
    SESSION_COOKIE_NAME: 'repix_session',
    SESSION_COOKIE_SAME_SITE: 'lax',
    SESSION_COOKIE_DOMAIN: '',
    SESSION_TTL_DAYS: 30,
    TRUST_PROXY: false,
    WEB_APP_URL: 'http://localhost:5173',
    OAUTH_STATE_SECRET: 'unit-test-oauth-state-secret-min-32-chars!',
    GOOGLE_CLIENT_ID: configured ? 'cid' : '',
    GOOGLE_CLIENT_SECRET: configured ? 'csecret' : '',
    GOOGLE_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/google/callback',
    CREDENTIALS_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
    REDIS_URL: 'redis://localhost:6379',
    META_APP_SECRET: '',
    META_WEBHOOK_VERIFY_TOKEN: '',
    META_GRAPH_API_VERSION: 'v25.0',
    AI_DEFAULT_PROVIDER: 'gemini',
    AI_DEFAULT_MODEL: 'gemini-2.5-flash',
    AI_REQUEST_TIMEOUT_MS: 30_000,
    AI_GEMINI_API_KEY: '',
    AI_OPENAI_API_KEY: '',
    AI_ANTHROPIC_API_KEY: '',
    AI_OPENAI_COMPATIBLE_BASE_URL: '',
    AI_OPENAI_COMPATIBLE_API_KEY: '',
    AI_FALLBACK_PROVIDER: '',
    AI_FALLBACK_MODEL: '',
    ALLOW_LOCAL_DEV_EGRESS: false,
    RESEND_API_KEY: '',
    MAIL_FROM: 'Repix <no-reply@repix.ai>',
    RESEND_API_URL: 'https://api.resend.com/emails',
    SENTRY_DSN: '',
    PLATFORM_ADMIN_EMAILS: [],
    DEFAULT_TRIAL_DAYS: 30,
  };

  const configService = new ConfigService<Env, true>(configValues);

  const moduleRef = await Test.createTestingModule({
    providers: [
      AuthService,
      { provide: PrismaService, useValue: {} },
      { provide: UsersService, useValue: {} },
      { provide: MembershipsService, useValue: {} },
      { provide: SessionsService, useValue: {} },
      { provide: AuditService, useValue: { record: recordAudit } },
      { provide: GOOGLE_OAUTH_CLIENT, useValue: googleClient },
      { provide: ConfigService, useValue: configService },
    ],
  }).compile();

  return { service: moduleRef.get(AuthService), recordAudit };
}

describe('AuthService (Google OAuth unit)', () => {
  it('normalizes preferredLanguage query parameter to ar or en', () => {
    expect(parsePreferredLanguage('en')).toBe('en');
    expect(parsePreferredLanguage('ar')).toBe('ar');
    expect(parsePreferredLanguage(undefined)).toBe('ar');
    expect(parsePreferredLanguage('fr')).toBe('ar');
  });

  it('redirects cleanly with oauth_not_configured when Google credentials are absent', async () => {
    const { service } = await createAuthServiceFixture({ configured: false });
    const start = service.startGoogleOAuth('en');

    expect(start.stateCookieValue).toBeNull();
    expect(start.redirectUrl).toBe(
      `http://localhost:5173/login?error=${OAuthLoginErrorCode.NotConfigured}`,
    );
  });

  it('handles user consent cancellation and rejects missing/unverified callbacks safely', async () => {
    const { service, recordAudit } = await createAuthServiceFixture({
      identity: {
        providerAccountId: 'sub-unverified',
        email: 'unverified@example.com',
        emailVerified: false,
        fullName: 'Unverified',
        avatarUrl: null,
      },
    });

    const cancelled = await service.completeGoogleOAuthCallback(
      { error: 'access_denied' },
      { ipAddress: null, userAgent: null, requestId: 'req-1' },
    );
    expect(cancelled.redirectUrl).toBe(
      `http://localhost:5173/login?error=${OAuthLoginErrorCode.Cancelled}`,
    );
    expect(cancelled.rawSessionToken).toBeNull();

    const start = service.startGoogleOAuth('en');
    const authUrl = new URL(start.redirectUrl);
    const state = authUrl.searchParams.get('state') ?? '';

    const unverified = await service.completeGoogleOAuthCallback(
      {
        code: 'valid-auth-code',
        state,
        signedStateCookie: start.stateCookieValue,
      },
      { ipAddress: null, userAgent: null, requestId: 'req-2' },
    );
    expect(unverified.redirectUrl).toBe(
      `http://localhost:5173/login?error=${OAuthLoginErrorCode.UnverifiedEmail}`,
    );
    expect(recordAudit).toHaveBeenCalledTimes(1);
  });
});
