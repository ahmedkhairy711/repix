import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { ExecutionMode, ExternalSystemEnvironment, KnowledgeEntryType } from '@repix/contracts';
import type {
  CopilotPortalSessionDto,
  ExternalSystemWithSecretsDto,
  WorkspaceKnowledgeChatResponseDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.AI_GEMINI_API_KEY = 'managed-gemini-test-key-0001';
});

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { AI_PROVIDER_FACTORY } from '../src/modules/ai/ai-provider.port.js';
import { MockAiAdapter } from '../src/modules/ai/providers/mock-ai.adapter.js';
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
  const pair = match?.split(';')[0];
  if (!pair) {
    throw new Error(`Expected Set-Cookie header containing non-empty ${cookieName}`);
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
    return found ? Promise.resolve(found) : Promise.reject(new Error('Invalid code'));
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

describe('Standalone Copilot Portal Session (024-copilot-enterprise-deployment) (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();
  const mockAiAdapter = new MockAiAdapter();
  let seq = 0;

  async function signIn(name: string): Promise<string> {
    seq += 1;
    const code = `code-portal-${String(seq)}`;
    fakeGoogle.registerCode(code, {
      providerAccountId: `sub-portal-${String(seq)}`,
      email: `${name}-${String(seq)}@example.eg`,
      emailVerified: true,
      fullName: name,
      avatarUrl: null,
    });
    const start = await request(app.getHttpServer()).get('/api/v1/auth/google/start').expect(302);
    const state = new URL(String(start.headers.location)).searchParams.get('state') ?? '';
    const stateCookie = extractNamedCookie(start.headers['set-cookie'], 'repix_oauth_state');
    const cb = await request(app.getHttpServer())
      .get(`/api/v1/auth/google/callback?code=${code}&state=${state}`)
      .set('Cookie', stateCookie)
      .expect(302);
    return extractNamedCookie(cb.headers['set-cookie'], 'repix_session');
  }

  async function createOwner(name: string) {
    const cookie = await signIn(name);
    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ name: `${name} Corp`, defaultLanguage: 'ar', timezone: 'Africa/Cairo' })
      .expect(201);
    const workspace: WorkspaceSummaryDto = wsRes.body;
    return { cookie, workspace };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GOOGLE_OAUTH_CLIENT)
      .useValue(fakeGoogle)
      .overrideProvider(AI_PROVIDER_FACTORY)
      .useValue({ create: () => mockAiAdapter })
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app, ['http://localhost:5174']);
    await app.init();

    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    throttlerStorage.reset();
    mockAiAdapter.reset();
    await prisma.actionExecution.deleteMany();
    await prisma.assistantMessage.deleteMany();
    await prisma.assistantThread.deleteMany();
    await prisma.copilotRun.deleteMany();
    await prisma.copilotSession.deleteMany();
    await prisma.approvalRequest.deleteMany();
    await prisma.actionPolicyRule.deleteMany();
    await prisma.actionDefinition.deleteMany();
    await prisma.externalSystem.deleteMany();
    await prisma.knowledgeEntry.deleteMany();
    await prisma.businessProfile.deleteMany();
    await prisma.aiUsageEvent.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.workspaceInvitation.deleteMany();
    await prisma.oAuthAccount.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tenantMember.deleteMany();
    await prisma.tenant.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  it('mints a verified HS256 Host JWT for Level 3 systems, streams a real run, reports Level 1 non-portal mode, and blocks cross-tenant access', async () => {
    const tenantA = await createOwner('Alpha');
    const tenantB = await createOwner('Beta');

    // Create Level 3 system (server_act_as)
    const l3Res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantA.workspace.id}/external-systems`)
      .set('Cookie', tenantA.cookie)
      .set(CSRF_HEADER)
      .send({
        name: 'Alpha ERP L3',
        environment: ExternalSystemEnvironment.Production,
        executionMode: ExecutionMode.ServerActAs,
        baseUrl: 'https://erp.alpha.example',
      })
      .expect(201);
    const l3System: ExternalSystemWithSecretsDto = l3Res.body;

    // Create Level 1 system (browser_proxy)
    const l1Res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantA.workspace.id}/external-systems`)
      .set('Cookie', tenantA.cookie)
      .set(CSRF_HEADER)
      .send({
        name: 'Alpha Browser CRM',
        environment: ExternalSystemEnvironment.Production,
        executionMode: ExecutionMode.BrowserProxy,
        baseUrl: 'https://crm.alpha.example',
      })
      .expect(201);
    const l1System: ExternalSystemWithSecretsDto = l1Res.body;

    // 1. Level 3 mints a real short-lived Host JWT
    const portalRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantA.workspace.id}/copilot/portal-session`)
      .set('Cookie', tenantA.cookie)
      .set(CSRF_HEADER)
      .send({ systemId: l3System.system.id })
      .expect(200);
    const session: CopilotPortalSessionDto = portalRes.body;
    expect(session.portalReady).toBe(true);
    expect(session.requiresUserToken).toBe(false);
    expect(session.identityToken).toBeTruthy();
    expect(session.expiresAt).toBeTruthy();

    // 2. Use the minted JWT directly with POST /api/v1/copilot/runs/stream
    mockAiAdapter.enqueueResult({
      text: 'أهلاً بك في بوابة المساعد المستقلة!',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 50,
      completionTokens: 15,
      totalTokens: 65,
    });

    const streamRes = await request(app.getHttpServer())
      .post('/api/v1/copilot/runs/stream')
      .send({
        publicKey: session.publicKey,
        identityToken: session.identityToken ?? undefined,
        prompt: 'مرحبا',
        locale: 'ar',
      })
      .expect(200);
    expect(streamRes.text).toContain('run.completed');
    expect(streamRes.text).toContain('أهلاً بك في بوابة المساعد المستقلة!');

    // 3. Level 1 reports portalReady = false cleanly
    const l1PortalRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantA.workspace.id}/copilot/portal-session`)
      .set('Cookie', tenantA.cookie)
      .set(CSRF_HEADER)
      .send({ systemId: l1System.system.id })
      .expect(200);
    expect(l1PortalRes.body.portalReady).toBe(false);
    expect(l1PortalRes.body.identityToken).toBeNull();

    // 4. Cross-tenant isolation (403 on foreign workspace, 404 on foreign systemId)
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantA.workspace.id}/copilot/portal-session`)
      .set('Cookie', tenantB.cookie)
      .set(CSRF_HEADER)
      .send({ systemId: l3System.system.id })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantB.workspace.id}/copilot/portal-session`)
      .set('Cookie', tenantB.cookie)
      .set(CSRF_HEADER)
      .send({ systemId: l3System.system.id })
      .expect(404);
  });

  it('answers grounded in workspace approved knowledge, emits hardened security headers, and enforces tenant isolation', async () => {
    const tenantA = await createOwner('KnowledgeAlpha');
    const tenantB = await createOwner('KnowledgeBeta');

    // Verify hardened security headers and removed x-powered-by
    const healthRes = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(healthRes.headers['x-powered-by']).toBeUndefined();
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.headers['x-frame-options']).toBe('DENY');

    // Create & approve a knowledge entry in Tenant A
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantA.workspace.id}/knowledge`)
      .set('Cookie', tenantA.cookie)
      .set(CSRF_HEADER)
      .send({
        type: KnowledgeEntryType.Faq,
        approve: true,
        content: {
          question: 'What is the consultation fee?',
          answer: 'Consultation costs 300 EGP.',
        },
      })
      .expect(201);

    mockAiAdapter.enqueueResult({
      text: 'The consultation fee is 300 EGP.',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 60,
      completionTokens: 12,
      totalTokens: 72,
    });

    const chatRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantA.workspace.id}/copilot/knowledge-chat`)
      .set('Cookie', tenantA.cookie)
      .set(CSRF_HEADER)
      .send({ message: 'What is the consultation fee?', locale: 'en' })
      .expect(200);
    const chatBody: WorkspaceKnowledgeChatResponseDto = chatRes.body;
    expect(chatBody.grounded).toBe(true);
    expect(chatBody.reply).toContain('300 EGP');
    expect(chatBody.citations).toHaveLength(1);
    expect(chatBody.citations[0]?.title).toBe('What is the consultation fee?');

    // Cross-tenant negative test: Tenant B cannot call Tenant A's knowledge-chat
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantA.workspace.id}/copilot/knowledge-chat`)
      .set('Cookie', tenantB.cookie)
      .set(CSRF_HEADER)
      .send({ message: 'What is the consultation fee?', locale: 'en' })
      .expect(403);

    // Tenant B's own workspace has zero knowledge and must never see Tenant A's data
    const tenantBRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantB.workspace.id}/copilot/knowledge-chat`)
      .set('Cookie', tenantB.cookie)
      .set(CSRF_HEADER)
      .send({ message: 'What is the consultation fee?', locale: 'en' })
      .expect(200);
    const tenantBBody: WorkspaceKnowledgeChatResponseDto = tenantBRes.body;
    expect(tenantBBody.grounded).toBe(false);
    expect(tenantBBody.citations).toEqual([]);
    expect(tenantBBody.actions?.map((a) => a.to)).toEqual([
      '/app/knowledge',
      '/app/settings/business',
      '/app/copilot',
    ]);

    // 1-Click Sample Knowledge Seeder: seeds 4 approved entries, idempotent, blocks cross-tenant
    const seedRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantB.workspace.id}/knowledge/seed-sample`)
      .set('Cookie', tenantB.cookie)
      .set(CSRF_HEADER)
      .send({})
      .expect(200);
    expect(seedRes.body).toEqual({ createdCount: 4, skipped: false });

    const seedAgainRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantB.workspace.id}/knowledge/seed-sample`)
      .set('Cookie', tenantB.cookie)
      .set(CSRF_HEADER)
      .send({})
      .expect(200);
    expect(seedAgainRes.body).toEqual({ createdCount: 0, skipped: true });

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantA.workspace.id}/knowledge/seed-sample`)
      .set('Cookie', tenantB.cookie)
      .set(CSRF_HEADER)
      .send({})
      .expect(403);

    // Live SSE streaming + thread persistence + reload + delete + cross-tenant protection
    mockAiAdapter.enqueueResult({
      text: 'Initial consultation costs 350 EGP.',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 50,
      completionTokens: 10,
      totalTokens: 60,
    });

    const sseRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenantB.workspace.id}/copilot/knowledge-chat/stream`)
      .set('Cookie', tenantB.cookie)
      .set(CSRF_HEADER)
      .send({ message: 'How much is the initial consultation?', locale: 'en' })
      .expect(200);
    expect(sseRes.text).toContain('event: thread.ready');
    expect(sseRes.text).toContain('event: message.completed');
    expect(sseRes.text).toContain('350 EGP');

    const threadsRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${tenantB.workspace.id}/copilot/threads`)
      .set('Cookie', tenantB.cookie)
      .expect(200);
    expect(threadsRes.body.length).toBeGreaterThanOrEqual(1);
    const createdThreadId = String(threadsRes.body[0].id);

    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${tenantB.workspace.id}/copilot/threads/${createdThreadId}`)
      .set('Cookie', tenantB.cookie)
      .expect(200);
    expect(detailRes.body.messages.length).toBe(2);

    // Tenant A cannot read Tenant B's persisted thread
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${tenantB.workspace.id}/copilot/threads/${createdThreadId}`)
      .set('Cookie', tenantA.cookie)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${tenantA.workspace.id}/copilot/threads/${createdThreadId}`)
      .set('Cookie', tenantA.cookie)
      .expect(404);

    // Delete thread cleanly
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${tenantB.workspace.id}/copilot/threads/${createdThreadId}`)
      .set('Cookie', tenantB.cookie)
      .set(CSRF_HEADER)
      .expect(204);
  });
});
