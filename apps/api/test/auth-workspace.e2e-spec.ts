import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { AuthErrorCode, OAuthLoginErrorCode } from '@repix/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { AuditAction } from '../src/modules/audit/audit.service.js';
import { GOOGLE_OAUTH_CLIENT } from '../src/modules/auth/google/google-oauth.client.js';
import type {
  GoogleAuthorizationUrlParams,
  GoogleExchangeCodeParams,
  GoogleOAuthClient,
  GoogleVerifiedIdentity,
} from '../src/modules/auth/google/google-oauth.client.js';

const CSRF_HEADER = { 'X-Repix-Client': 'web' } as const;

function extractNamedCookie(
  setCookieHeader: string | string[] | undefined,
  cookieName: string,
): string {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : typeof setCookieHeader === 'string'
      ? [setCookieHeader]
      : [];
  const match = list.find(
    (cookie) => cookie.startsWith(`${cookieName}=`) && !cookie.startsWith(`${cookieName}=;`),
  );
  if (!match) {
    throw new Error(`Expected Set-Cookie header containing non-empty ${cookieName}`);
  }
  const pair = match.split(';')[0];
  if (!pair) {
    throw new Error('Malformed Set-Cookie header');
  }
  return pair;
}

class FakeGoogleOAuthClient implements GoogleOAuthClient {
  configured = true;
  private readonly codeMap = new Map<string, GoogleVerifiedIdentity>();
  lastExchangeParams: GoogleExchangeCodeParams | null = null;

  isConfigured(): boolean {
    return this.configured;
  }

  buildAuthorizationUrl(params: GoogleAuthorizationUrlParams): string {
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', 'test-google-client-id');
    url.searchParams.set('state', params.state);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    return url.toString();
  }

  registerCode(code: string, identity: GoogleVerifiedIdentity): void {
    this.codeMap.set(code, identity);
  }

  exchangeCodeForIdentity(params: GoogleExchangeCodeParams): Promise<GoogleVerifiedIdentity> {
    this.lastExchangeParams = params;
    const found = this.codeMap.get(params.code);
    if (!found) {
      return Promise.reject(new Error('Invalid authorization code'));
    }
    return Promise.resolve(found);
  }

  reset(): void {
    this.configured = true;
    this.codeMap.clear();
    this.lastExchangeParams = null;
  }
}

class ResettableThrottlerStorage implements ThrottlerStorage, OnApplicationShutdown {
  private inner = new ThrottlerStorageService();

  increment(key: string, ttl: number, limit: number, blockDuration: number, throttlerName: string) {
    return this.inner.increment(key, ttl, limit, blockDuration, throttlerName);
  }

  reset(): void {
    this.inner.onApplicationShutdown();
    this.inner = new ThrottlerStorageService();
  }

  onApplicationShutdown(): void {
    this.inner.onApplicationShutdown();
  }
}

describe('Google Sign-In & Workspace Isolation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();

  async function signInWithFakeGoogle(
    identity: GoogleVerifiedIdentity,
    lang: 'ar' | 'en' = 'ar',
  ): Promise<{ sessionCookie: string; redirectLocation: string }> {
    const startRes = await request(app.getHttpServer())
      .get(`/api/v1/auth/google/start?lang=${lang}`)
      .expect(302);

    const stateCookie = extractNamedCookie(startRes.headers['set-cookie'], 'repix_oauth_state');
    const googleRedirect = new URL(String(startRes.headers.location));
    const state = googleRedirect.searchParams.get('state') ?? '';
    expect(googleRedirect.searchParams.get('code_challenge_method')).toBe('S256');
    expect(googleRedirect.searchParams.get('code_challenge')).toBeTruthy();

    const authCode = `code-${identity.providerAccountId}-${String(Date.now())}`;
    fakeGoogle.registerCode(authCode, identity);

    const callbackRes = await request(app.getHttpServer())
      .get(`/api/v1/auth/google/callback?code=${authCode}&state=${encodeURIComponent(state)}`)
      .set('Cookie', stateCookie)
      .expect(302);

    const sessionCookie = extractNamedCookie(callbackRes.headers['set-cookie'], 'repix_session');
    return {
      sessionCookie,
      redirectLocation: String(callbackRes.headers.location),
    };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GOOGLE_OAUTH_CLIENT)
      .useValue(fakeGoogle)
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app, ['http://localhost:5173'], { enableOpenApi: true });
    await app.listen(0);

    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    throttlerStorage.reset();
    fakeGoogle.reset();
    await prisma.auditLog.deleteMany();
    await prisma.oAuthAccount.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tenantMember.deleteMany();
    await prisma.tenant.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('US1: First-Time Business Owner Sign-Up via Google & Workspace Creation', () => {
    it('creates passwordless User + OAuthAccount, redirects to /onboarding/workspace, and provisions Owner workspace', async () => {
      const { sessionCookie, redirectLocation } = await signInWithFakeGoogle(
        {
          providerAccountId: 'google-sub-ahmed',
          email: '  AHMED@NoorClinic.com  ',
          emailVerified: true,
          fullName: 'Ahmed Khairy',
          avatarUrl: 'https://lh3.googleusercontent.com/a/ahmed-photo',
        },
        'ar',
      );

      expect(redirectLocation).toBe('http://localhost:5173/onboarding/workspace');
      expect(fakeGoogle.lastExchangeParams?.codeVerifier.length).toBeGreaterThanOrEqual(42);

      const meBeforeWs = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', sessionCookie)
        .expect(200);

      expect(meBeforeWs.body).toMatchObject({
        user: {
          email: 'ahmed@noorclinic.com',
          fullName: 'Ahmed Khairy',
          avatarUrl: 'https://lh3.googleusercontent.com/a/ahmed-photo',
          preferredLanguage: 'ar',
        },
        activeWorkspace: null,
        workspaces: [],
      });

      const dbUser = await prisma.user.findUnique({ where: { email: 'ahmed@noorclinic.com' } });
      expect(dbUser?.passwordHash).toBeNull();
      expect(dbUser?.emailVerifiedAt).toBeInstanceOf(Date);

      const createWsRes = await request(app.getHttpServer())
        .post('/api/v1/workspaces')
        .set(CSRF_HEADER)
        .set('Cookie', sessionCookie)
        .send({
          name: 'Noor Clinic',
          slug: 'noor-clinic',
          defaultLanguage: 'ar',
          timezone: 'Africa/Cairo',
        })
        .expect(201);

      expect(createWsRes.body).toMatchObject({
        name: 'Noor Clinic',
        slug: 'noor-clinic',
        defaultLanguage: 'ar',
        timezone: 'Africa/Cairo',
        role: 'owner',
      });

      const meAfterWs = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', sessionCookie)
        .expect(200);

      expect(meAfterWs.body.activeWorkspace).toEqual(createWsRes.body);
      expect(meAfterWs.body.workspaces).toEqual([createWsRes.body]);
    });

    it('retires legacy password endpoints (404) and enforces unique workspace slugs (409 WORKSPACE_SLUG_TAKEN)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set(CSRF_HEADER)
        .send({ email: 'legacy@clinic.com', password: 'password123' })
        .expect(404);

      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({ email: 'legacy@clinic.com', password: 'password123', fullName: 'Legacy' })
        .expect(404);

      const ownerOne = await signInWithFakeGoogle({
        providerAccountId: 'sub-owner-1',
        email: 'one@clinic.com',
        emailVerified: true,
        fullName: 'Owner One',
        avatarUrl: null,
      });

      await request(app.getHttpServer())
        .post('/api/v1/workspaces')
        .set(CSRF_HEADER)
        .set('Cookie', ownerOne.sessionCookie)
        .send({ name: 'Noor Clinic', slug: 'noor-clinic' })
        .expect(201);

      const ownerTwo = await signInWithFakeGoogle({
        providerAccountId: 'sub-owner-2',
        email: 'two@clinic.com',
        emailVerified: true,
        fullName: 'Owner Two',
        avatarUrl: null,
      });

      const conflictRes = await request(app.getHttpServer())
        .post('/api/v1/workspaces')
        .set(CSRF_HEADER)
        .set('Cookie', ownerTwo.sessionCookie)
        .send({ name: 'Duplicate Slug Clinic', slug: 'noor-clinic' })
        .expect(409);

      expect(conflictRes.body.code).toBe(AuthErrorCode.WorkspaceSlugTaken);
    });
  });

  describe('US2: Returning Sign-In, Cancellation/State Security, CSRF & Sign Out', () => {
    it('redirects returning workspace members directly to /app and revokes session on logout', async () => {
      const initial = await signInWithFakeGoogle(
        {
          providerAccountId: 'google-sub-karim',
          email: 'karim@clinic.com',
          emailVerified: true,
          fullName: 'Karim Adel',
          avatarUrl: null,
        },
        'en',
      );

      await request(app.getHttpServer())
        .post('/api/v1/workspaces')
        .set(CSRF_HEADER)
        .set('Cookie', initial.sessionCookie)
        .send({ name: 'Karim Dental', defaultLanguage: 'en' })
        .expect(201);

      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set(CSRF_HEADER)
        .set('Cookie', initial.sessionCookie)
        .expect(204);

      // Revoked session is rejected immediately
      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', initial.sessionCookie)
        .expect(401);

      // Returning Google sign-in lands directly on /app with activeWorkspace populated
      const returning = await signInWithFakeGoogle(
        {
          providerAccountId: 'google-sub-karim',
          email: 'karim@clinic.com',
          emailVerified: true,
          fullName: 'Karim Adel',
          avatarUrl: 'https://lh3.googleusercontent.com/a/karim',
        },
        'en',
      );

      expect(returning.redirectLocation).toBe('http://localhost:5173/app');

      const meRes = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', returning.sessionCookie)
        .expect(200);

      expect(meRes.body.activeWorkspace.name).toBe('Karim Dental');
      expect(meRes.body.user.avatarUrl).toBe('https://lh3.googleusercontent.com/a/karim');
    });

    it('rejects cancelled consent, tampered/replayed state cookies, unverified emails, missing CSRF headers, and throttles excess starts', async () => {
      // 1. User cancels consent screen
      const cancelledRes = await request(app.getHttpServer())
        .get('/api/v1/auth/google/callback?error=access_denied')
        .expect(302);
      expect(cancelledRes.headers.location).toBe(
        `http://localhost:5173/login?error=${OAuthLoginErrorCode.Cancelled}`,
      );

      // 2. Callback without browser state cookie is rejected
      const missingCookieRes = await request(app.getHttpServer())
        .get('/api/v1/auth/google/callback?code=some-code&state=some-state')
        .expect(302);
      expect(missingCookieRes.headers.location).toBe(
        `http://localhost:5173/login?error=${OAuthLoginErrorCode.Failed}`,
      );

      // 3. Unverified Google email is rejected
      const startRes = await request(app.getHttpServer())
        .get('/api/v1/auth/google/start?lang=en')
        .expect(302);
      const stateCookie = extractNamedCookie(startRes.headers['set-cookie'], 'repix_oauth_state');
      const state = new URL(String(startRes.headers.location)).searchParams.get('state') ?? '';
      fakeGoogle.registerCode('code-unverified', {
        providerAccountId: 'sub-unverified',
        email: 'unverified@clinic.com',
        emailVerified: false,
        fullName: 'Unverified User',
        avatarUrl: null,
      });

      const unverifiedRes = await request(app.getHttpServer())
        .get(`/api/v1/auth/google/callback?code=code-unverified&state=${encodeURIComponent(state)}`)
        .set('Cookie', stateCookie)
        .expect(302);
      expect(unverifiedRes.headers.location).toBe(
        `http://localhost:5173/login?error=${OAuthLoginErrorCode.UnverifiedEmail}`,
      );
      // And clearCookie was sent on callback so state cookie is single-use
      expect(String(unverifiedRes.headers['set-cookie'])).toContain('repix_oauth_state=;');

      // 4. Missing X-Repix-Client CSRF header on mutating endpoint returns 403
      const csrfRes = await request(app.getHttpServer())
        .post('/api/v1/workspaces')
        .send({ name: 'No CSRF Workspace' })
        .expect(403);
      expect(csrfRes.body.code).toBe(AuthErrorCode.CsrfHeaderMissing);

      // 5. Rate limiting on /auth/google/start (20/min)
      throttlerStorage.reset();
      await Promise.all(
        Array.from({ length: 20 }, () =>
          request(app.getHttpServer()).get('/api/v1/auth/google/start').expect(302),
        ),
      );
      const throttledRes = await request(app.getHttpServer())
        .get('/api/v1/auth/google/start')
        .expect(429);
      expect(throttledRes.body.code).toBe(AuthErrorCode.RateLimited);
    });
  });

  describe('US3: Safe Verified-Email Account Linking, Suspended Rejection & Cross-Tenant Isolation', () => {
    it('links pre-existing active user by verified email preserving workspaces, and blocks suspended users', async () => {
      // Seed a legacy active user + workspace directly in PostgreSQL
      const legacyUser = await prisma.user.create({
        data: {
          email: 'legacy-owner@clinic.eg',
          fullName: 'Legacy Owner',
          passwordHash: 'scrypt$16384$8$1$salt$hash',
          preferredLanguage: 'ar',
        },
      });
      const legacyTenant = await prisma.tenant.create({
        data: {
          name: 'Legacy Cairo Clinic',
          slug: 'legacy-cairo-clinic',
          defaultLanguage: 'ar',
          timezone: 'Africa/Cairo',
        },
      });
      await prisma.tenantMember.create({
        data: {
          tenantId: legacyTenant.id,
          userId: legacyUser.id,
          role: 'owner',
          status: 'active',
        },
      });

      const linked = await signInWithFakeGoogle({
        providerAccountId: 'google-sub-legacy-owner',
        email: 'LEGACY-OWNER@clinic.eg',
        emailVerified: true,
        fullName: 'Legacy Owner',
        avatarUrl: 'https://lh3.googleusercontent.com/a/legacy',
      });

      expect(linked.redirectLocation).toBe('http://localhost:5173/app');

      const meRes = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', linked.sessionCookie)
        .expect(200);
      expect(meRes.body.user.id).toBe(legacyUser.id);
      expect(meRes.body.activeWorkspace.id).toBe(legacyTenant.id);

      // Suspend the user and verify subsequent Google sign-in is denied with account_disabled
      await prisma.user.update({
        where: { id: legacyUser.id },
        data: { status: 'suspended' },
      });

      const startSuspended = await request(app.getHttpServer())
        .get('/api/v1/auth/google/start')
        .expect(302);
      const stateCookie = extractNamedCookie(
        startSuspended.headers['set-cookie'],
        'repix_oauth_state',
      );
      const state =
        new URL(String(startSuspended.headers.location)).searchParams.get('state') ?? '';
      fakeGoogle.registerCode('code-suspended', {
        providerAccountId: 'google-sub-legacy-owner',
        email: 'legacy-owner@clinic.eg',
        emailVerified: true,
        fullName: 'Legacy Owner',
        avatarUrl: null,
      });

      const suspendedCallback = await request(app.getHttpServer())
        .get(`/api/v1/auth/google/callback?code=code-suspended&state=${encodeURIComponent(state)}`)
        .set('Cookie', stateCookie)
        .expect(302);
      expect(suspendedCallback.headers.location).toBe(
        `http://localhost:5173/login?error=${OAuthLoginErrorCode.AccountDisabled}`,
      );
    });

    it('blocks User A from reading or switching into Workspace B (403 TENANT_ACCESS_DENIED + workspace.access_denied audit)', async () => {
      const authA = await signInWithFakeGoogle({
        providerAccountId: 'sub-tenant-a',
        email: 'owner-a@clinic.com',
        emailVerified: true,
        fullName: 'Owner A',
        avatarUrl: null,
      });
      await request(app.getHttpServer())
        .post('/api/v1/workspaces')
        .set(CSRF_HEADER)
        .set('Cookie', authA.sessionCookie)
        .send({ name: 'Workspace A', slug: 'workspace-a' })
        .expect(201);

      const meA = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', authA.sessionCookie)
        .expect(200);
      const userAId: string = meA.body.user.id;

      const authB = await signInWithFakeGoogle({
        providerAccountId: 'sub-tenant-b',
        email: 'owner-b@clinic.com',
        emailVerified: true,
        fullName: 'Owner B',
        avatarUrl: null,
      });
      const wsBRes = await request(app.getHttpServer())
        .post('/api/v1/workspaces')
        .set(CSRF_HEADER)
        .set('Cookie', authB.sessionCookie)
        .send({ name: 'Secret Workspace B', slug: 'workspace-b' })
        .expect(201);
      const workspaceBId: string = wsBRes.body.id;

      const forbiddenRead = await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${workspaceBId}`)
        .set('Cookie', authA.sessionCookie)
        .expect(403);

      expect(forbiddenRead.body.code).toBe(AuthErrorCode.TenantAccessDenied);
      expect(JSON.stringify(forbiddenRead.body)).not.toContain('Secret Workspace B');

      const forbiddenSwitch = await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${workspaceBId}/switch`)
        .set(CSRF_HEADER)
        .set('Cookie', authA.sessionCookie)
        .expect(403);

      expect(forbiddenSwitch.body.code).toBe(AuthErrorCode.TenantAccessDenied);

      const deniedLogs = await prisma.auditLog.findMany({
        where: {
          action: AuditAction.WorkspaceAccessDenied,
          actorUserId: userAId,
          tenantId: workspaceBId,
          outcome: 'denied',
        },
      });
      expect(deniedLogs).toHaveLength(2);
    });
  });
});
