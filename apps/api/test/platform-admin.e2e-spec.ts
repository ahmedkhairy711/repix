import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { AuthErrorCode, PlanTier, WorkspaceAccessState, WorkspaceStatus } from '@repix/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const prevAdminEnv = vi.hoisted(() => {
  const prev = process.env.PLATFORM_ADMIN_EMAILS;
  process.env.PLATFORM_ADMIN_EMAILS = 'founder@repix.ai';
  return prev;
});

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { GOOGLE_OAUTH_CLIENT } from '../src/modules/auth/google/google-oauth.client.js';
import type {
  GoogleAuthorizationUrlParams,
  GoogleExchangeCodeParams,
  GoogleOAuthClient,
  GoogleVerifiedIdentity,
} from '../src/modules/auth/google/google-oauth.client.js';

const CSRF_HEADER = { 'X-Repix-Client': 'web' } as const;

function parseBodyData(body: unknown): Record<string, unknown> {
  const parsed: unknown = JSON.parse(JSON.stringify(body));
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Expected JSON object body');
  }
  return Object.fromEntries(Object.entries(parsed));
}

function parseBodyErrorCode(body: unknown): string {
  const parsed: unknown = JSON.parse(JSON.stringify(body));
  if (typeof parsed !== 'object' || parsed === null) {
    return '';
  }
  const directCode: unknown = Reflect.get(parsed, 'code');
  if (typeof directCode === 'string') {
    return directCode;
  }
  const err: unknown = Reflect.get(parsed, 'error');
  if (typeof err !== 'object' || err === null) {
    return '';
  }
  const nestedCode: unknown = Reflect.get(err, 'code');
  return typeof nestedCode === 'string' ? nestedCode : '';
}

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
  private readonly codeMap = new Map<string, GoogleVerifiedIdentity>();
  isConfigured(): boolean {
    return true;
  }
  buildAuthorizationUrl(params: GoogleAuthorizationUrlParams): string {
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('state', params.state);
    return url.toString();
  }
  registerCode(code: string, identity: GoogleVerifiedIdentity): void {
    this.codeMap.set(code, identity);
  }
  exchangeCodeForIdentity(params: GoogleExchangeCodeParams): Promise<GoogleVerifiedIdentity> {
    const found = this.codeMap.get(params.code);
    return found ? Promise.resolve(found) : Promise.reject(new Error('Unknown code'));
  }
  reset(): void {
    this.codeMap.clear();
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

describe('Trial Entitlements, Kill Switch & Platform Admin (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();

  async function signInAs(code: string, email: string, fullName: string): Promise<string> {
    fakeGoogle.registerCode(code, {
      providerAccountId: `google-${code}`,
      email,
      emailVerified: true,
      fullName,
      avatarUrl: null,
    });
    const start = await request(app.getHttpServer()).get('/api/v1/auth/google/start');
    const stateCookie = extractNamedCookie(start.headers['set-cookie'], 'repix_oauth_state');
    const state = new URL(start.headers.location ?? '').searchParams.get('state') ?? '';
    const cb = await request(app.getHttpServer())
      .get(`/api/v1/auth/google/callback?code=${code}&state=${encodeURIComponent(state)}`)
      .set('Cookie', [stateCookie]);
    return extractNamedCookie(cb.headers['set-cookie'], 'repix_session');
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GOOGLE_OAUTH_CLIENT)
      .useValue(fakeGoogle)
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app, []);
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    fakeGoogle.reset();
    throttlerStorage.reset();
    await prisma.auditLog.deleteMany();
    await prisma.knowledgeEntry.deleteMany();
    await prisma.session.deleteMany();
    await prisma.workspaceInvitation.deleteMany();
    await prisma.tenantMember.deleteMany();
    await prisma.tenant.deleteMany();
    await prisma.oAuthAccount.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await app.close();
    if (prevAdminEnv === undefined) {
      delete process.env.PLATFORM_ADMIN_EMAILS;
    } else {
      process.env.PLATFORM_ADMIN_EMAILS = prevAdminEnv;
    }
  });

  it('enforces platform admin allowlist, trial expiry read-only mode, and instant suspend kill switch', async () => {
    const founderCookie = await signInAs('founder', 'founder@repix.ai', 'Founder');
    const customerCookie = await signInAs('customer', 'customer@acme.com', 'Customer');

    const createdWs = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', [customerCookie])
      .set(CSRF_HEADER)
      .send({ name: 'Acme Beta', slug: 'acme-beta' })
      .expect(201);
    const workspace = parseBodyData(createdWs.body);
    const workspaceId = String(workspace.id);
    expect(workspace.planTier).toBe(PlanTier.Trial);
    expect(workspace.daysRemaining).toBe(30);

    // Non-allowlisted customer MUST be denied platform-admin endpoints
    const customerMe = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', [customerCookie])
      .expect(200);
    expect(parseBodyData(customerMe.body).isPlatformAdmin).toBe(false);

    const deniedList = await request(app.getHttpServer())
      .get('/api/v1/platform-admin/workspaces')
      .set('Cookie', [customerCookie])
      .expect(403);
    expect(parseBodyErrorCode(deniedList.body)).toBe(AuthErrorCode.PlatformAdminRequired);

    // Allowlisted founder sees workspace & live counts
    const founderMe = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', [founderCookie])
      .expect(200);
    expect(parseBodyData(founderMe.body).isPlatformAdmin).toBe(true);

    const adminList = await request(app.getHttpServer())
      .get('/api/v1/platform-admin/workspaces?q=acme')
      .set('Cookie', [founderCookie])
      .expect(200);
    const itemsVal = parseBodyData(adminList.body).items;
    expect(Array.isArray(itemsVal)).toBe(true);
    expect(itemsVal).toHaveLength(1);
    expect(itemsVal).toEqual([expect.objectContaining({ ownerEmail: 'customer@acme.com' })]);

    // Expire trial: GET remains read-only (200), POST mutation blocked (403 TRIAL_EXPIRED)
    await request(app.getHttpServer())
      .patch(`/api/v1/platform-admin/workspaces/${workspaceId}/subscription`)
      .set('Cookie', [founderCookie])
      .set(CSRF_HEADER)
      .send({ trialEndsAt: '2020-01-01T00:00:00.000Z' })
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceId}/knowledge`)
      .set('Cookie', [customerCookie])
      .expect(200);

    const blockedMutation = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/knowledge`)
      .set('Cookie', [customerCookie])
      .set(CSRF_HEADER)
      .send({ type: 'faq', content: { question: 'Q?', answer: 'A!' } })
      .expect(403);
    expect(parseBodyErrorCode(blockedMutation.body)).toBe(AuthErrorCode.TrialExpired);

    // Suspend Kill Switch: blocks BOTH GET and POST with 403 WORKSPACE_SUSPENDED
    await request(app.getHttpServer())
      .patch(`/api/v1/platform-admin/workspaces/${workspaceId}/subscription`)
      .set('Cookie', [founderCookie])
      .set(CSRF_HEADER)
      .send({ status: WorkspaceStatus.Suspended, statusReason: 'Trial review pause' })
      .expect(200);

    const blockedRead = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceId}/knowledge`)
      .set('Cookie', [customerCookie])
      .expect(403);
    expect(parseBodyErrorCode(blockedRead.body)).toBe(AuthErrorCode.WorkspaceSuspended);

    const suspendedMe = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', [customerCookie])
      .expect(200);
    expect(parseBodyData(suspendedMe.body).activeWorkspace).toMatchObject({
      accessState: WorkspaceAccessState.Suspended,
    });

    // Reactivate & extend +14 days -> customer regains full access
    await request(app.getHttpServer())
      .patch(`/api/v1/platform-admin/workspaces/${workspaceId}/subscription`)
      .set('Cookie', [founderCookie])
      .set(CSRF_HEADER)
      .send({ status: WorkspaceStatus.Active, extendTrialDays: 14 })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/knowledge`)
      .set('Cookie', [customerCookie])
      .set(CSRF_HEADER)
      .send({ type: 'faq', content: { question: 'Pricing?', answer: 'Contact sales.' } })
      .expect(201);
  });
});
