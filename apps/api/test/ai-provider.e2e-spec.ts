import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import {
  AiConfigMode,
  AiFeatureSource,
  AiProviderId,
  AiQuotaStatus,
  AiUsageOutcome,
  AuthErrorCode,
  TenantRole,
} from '@repix/contracts';
import type {
  AiCatalogDto,
  AiConnectionTestResultDto,
  CreatedWorkspaceInvitationDto,
  MonthlyAiUsageSummaryDto,
  WorkspaceAiConfigDto,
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
import { AiExecutionService } from '../src/modules/ai/ai-execution.service.js';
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

describe('AI Provider Core & Workspace AI Settings (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let aiExecution: AiExecutionService;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();
  const mockAiAdapter = new MockAiAdapter();

  let seq = 0;

  async function signInWithGoogle(email: string, fullName: string): Promise<string> {
    seq += 1;
    const code = `google-ai-code-${seq}`;
    fakeGoogle.registerCode(code, {
      providerAccountId: `google-sub-ai-${seq}`,
      email,
      emailVerified: true,
      fullName,
      avatarUrl: null,
    });

    const start = await request(app.getHttpServer()).get('/api/v1/auth/google/start').expect(302);
    const location = start.headers.location;
    if (typeof location !== 'string') {
      throw new Error('Expected redirect location from google/start');
    }
    const state = new URL(location).searchParams.get('state');
    const stateCookie = extractNamedCookie(start.headers['set-cookie'], 'repix_oauth_state');

    const callback = await request(app.getHttpServer())
      .get(`/api/v1/auth/google/callback?code=${code}&state=${state ?? ''}`)
      .set('Cookie', stateCookie)
      .expect(302);

    return extractNamedCookie(callback.headers['set-cookie'], 'repix_session');
  }

  async function createWorkspace(cookie: string, name: string): Promise<WorkspaceSummaryDto> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ name })
      .expect(201);
    const workspace: WorkspaceSummaryDto = res.body;
    return workspace;
  }

  async function inviteAndJoin(
    ownerCookie: string,
    workspaceId: string,
    email: string,
    fullName: string,
    role: TenantRole,
  ): Promise<string> {
    const inviteRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({ email, role })
      .expect(201);
    const invitation: CreatedWorkspaceInvitationDto = inviteRes.body;
    const inviteToken = new URL(invitation.inviteUrl).searchParams.get('token') ?? '';

    const memberCookie = await signInWithGoogle(email, fullName);
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', memberCookie)
      .set(CSRF_HEADER)
      .send({ token: inviteToken })
      .expect(200);

    return memberCookie;
  }

  beforeAll(async () => {
    process.env.AI_GEMINI_API_KEY = 'managed-gemini-test-key-0001';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GOOGLE_OAUTH_CLIENT)
      .useValue(fakeGoogle)
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .overrideProvider(AI_PROVIDER_FACTORY)
      .useValue({ create: () => mockAiAdapter })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app, ['http://localhost:5173']);
    await app.init();
    prisma = app.get(PrismaService);
    aiExecution = app.get(AiExecutionService);
  });

  beforeEach(async () => {
    throttlerStorage.reset();
    mockAiAdapter.reset();
    await prisma.aiUsageEvent.deleteMany();
    await prisma.tenantAiConfig.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.workspaceInvitation.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tenantMember.deleteMany();
    await prisma.oAuthAccount.deleteMany();
    await prisma.tenant.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves catalog and default managed config, encrypts BYO-Key at rest, rotates & clears on switch to managed', async () => {
    const ownerCookie = await signInWithGoogle('owner-ai@example.com', 'Owner AI');
    const ws = await createWorkspace(ownerCookie, 'AI Clinic');

    const catalogRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/ai/catalog`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const catalog: AiCatalogDto = catalogRes.body;
    expect(catalog.models.length).toBeGreaterThanOrEqual(6);

    const initialRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/ai/config`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const initial: WorkspaceAiConfigDto = initialRes.body;
    expect(initial.mode).toBe(AiConfigMode.Managed);
    expect(initial.hasApiKey).toBe(false);
    expect(initial.apiKeyHint).toBeNull();
    expect(initial.version).toBe(0);

    // Reject BYO-Key without apiKey
    const missingKeyRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/ai/config`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        mode: AiConfigMode.ByoKey,
        provider: AiProviderId.OpenAi,
        model: 'gpt-4.1-mini',
        monthlyTokenLimit: 1_000_000,
        expectedVersion: 0,
      })
      .expect(400);
    expect(missingKeyRes.body.code).toBe(AuthErrorCode.AiApiKeyRequired);

    // Reject provider/model mismatch
    const mismatchRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/ai/config`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        mode: AiConfigMode.ByoKey,
        provider: AiProviderId.Gemini,
        model: 'gpt-4.1-mini',
        apiKey: 'sk-openai-secret-9876',
        monthlyTokenLimit: 1_000_000,
        expectedVersion: 0,
      })
      .expect(400);
    expect(mismatchRes.body.code).toBe(AuthErrorCode.AiModelProviderMismatch);

    // Save BYO-Key
    const rawSecret = 'sk-openai-live-secret-9876';
    const savedRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/ai/config`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        mode: AiConfigMode.ByoKey,
        provider: AiProviderId.OpenAi,
        model: 'gpt-4.1-mini',
        apiKey: rawSecret,
        monthlyTokenLimit: 2_000_000,
        expectedVersion: 0,
      })
      .expect(200);
    const saved: WorkspaceAiConfigDto = savedRes.body;
    expect(saved.mode).toBe(AiConfigMode.ByoKey);
    expect(saved.hasApiKey).toBe(true);
    expect(saved.apiKeyHint).toBe('9876');
    expect(saved.version).toBe(1);
    expect(JSON.stringify(savedRes.body)).not.toContain(rawSecret);

    // Verify encrypted at rest in DB
    const dbRow = await prisma.tenantAiConfig.findUniqueOrThrow({ where: { tenantId: ws.id } });
    expect(dbRow.encryptedApiKey).toBeTruthy();
    expect(dbRow.encryptedApiKey).not.toContain(rawSecret);
    expect(dbRow.encryptedApiKey?.startsWith('v1.')).toBe(true);

    // Update model only without resending key (preserves existing key)
    const modelUpdatedRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/ai/config`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        mode: AiConfigMode.ByoKey,
        provider: AiProviderId.OpenAi,
        model: 'gpt-4.1',
        monthlyTokenLimit: 2_000_000,
        expectedVersion: 1,
      })
      .expect(200);
    const modelUpdated: WorkspaceAiConfigDto = modelUpdatedRes.body;
    expect(modelUpdated.apiKeyHint).toBe('9876');
    expect(modelUpdated.version).toBe(2);

    // Stale expectedVersion -> 409
    const staleRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/ai/config`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        mode: AiConfigMode.Managed,
        provider: AiProviderId.Gemini,
        model: 'gemini-2.5-flash',
        monthlyTokenLimit: 500_000,
        expectedVersion: 1,
      })
      .expect(409);
    expect(staleRes.body.code).toBe(AuthErrorCode.AiConfigVersionConflict);

    // Switch back to Managed -> permanently clears encrypted key
    const managedRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/ai/config`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        mode: AiConfigMode.Managed,
        provider: AiProviderId.Gemini,
        model: 'gemini-2.5-flash',
        monthlyTokenLimit: 500_000,
        expectedVersion: 2,
      })
      .expect(200);
    const managed: WorkspaceAiConfigDto = managedRes.body;
    expect(managed.hasApiKey).toBe(false);
    expect(managed.apiKeyHint).toBeNull();

    const clearedRow = await prisma.tenantAiConfig.findUniqueOrThrow({
      where: { tenantId: ws.id },
    });
    expect(clearedRow.encryptedApiKey).toBeNull();
    expect(clearedRow.apiKeyHint).toBeNull();

    // Verify audit trail entries exist and contain no secret
    const audits = await prisma.auditLog.findMany({ where: { tenantId: ws.id } });
    const actions = audits.map((a) => a.action);
    expect(actions).toContain('ai_config.updated');
    expect(actions).toContain('ai_config.key_rotated');
    expect(actions).toContain('ai_config.key_removed');
    expect(JSON.stringify(audits)).not.toContain(rawSecret);
  });

  it('enforces Agent read-only RBAC and strict cross-workspace isolation on all routes', async () => {
    const ownerACookie = await signInWithGoogle('owner-a@example.com', 'Owner A');
    const wsA = await createWorkspace(ownerACookie, 'Workspace A');
    const agentACookie = await inviteAndJoin(
      ownerACookie,
      wsA.id,
      'agent-a@example.com',
      'Agent A',
      TenantRole.Agent,
    );

    const ownerBCookie = await signInWithGoogle('owner-b@example.com', 'Owner B');
    await createWorkspace(ownerBCookie, 'Workspace B');

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.id}/ai/config`)
      .set('Cookie', ownerACookie)
      .set(CSRF_HEADER)
      .send({
        mode: AiConfigMode.ByoKey,
        provider: AiProviderId.Anthropic,
        model: 'claude-haiku-4-5',
        apiKey: 'sk-ant-secret-key-4321',
        monthlyTokenLimit: 1_000_000,
        expectedVersion: 0,
      })
      .expect(200);

    // Agent sees redacted config (no key hint)
    const agentConfigRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.id}/ai/config`)
      .set('Cookie', agentACookie)
      .expect(200);
    const agentConfig: WorkspaceAiConfigDto = agentConfigRes.body;
    expect(agentConfig.mode).toBe(AiConfigMode.ByoKey);
    expect(agentConfig.hasApiKey).toBe(false);
    expect(agentConfig.apiKeyHint).toBeNull();

    // Agent blocked from writes and connection tests
    const agentWriteRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.id}/ai/config`)
      .set('Cookie', agentACookie)
      .set(CSRF_HEADER)
      .send({
        mode: AiConfigMode.Managed,
        provider: AiProviderId.Gemini,
        model: 'gemini-2.5-flash',
        monthlyTokenLimit: 500_000,
        expectedVersion: 1,
      })
      .expect(403);
    expect(agentWriteRes.body.code).toBe(AuthErrorCode.InsufficientRole);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.id}/ai/config/test-connection`)
      .set('Cookie', agentACookie)
      .set(CSRF_HEADER)
      .send({})
      .expect(403);

    // Cross-tenant negative tests: Owner B cannot access Workspace A on ANY route
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.id}/ai/catalog`)
      .set('Cookie', ownerBCookie)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.id}/ai/config`)
      .set('Cookie', ownerBCookie)
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.id}/ai/config`)
      .set('Cookie', ownerBCookie)
      .set(CSRF_HEADER)
      .send({
        mode: AiConfigMode.Managed,
        provider: AiProviderId.Gemini,
        model: 'gemini-2.5-flash',
        monthlyTokenLimit: 500_000,
        expectedVersion: 1,
      })
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.id}/ai/config/test-connection`)
      .set('Cookie', ownerBCookie)
      .set(CSRF_HEADER)
      .send({})
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.id}/ai/usage`)
      .set('Cookie', ownerBCookie)
      .expect(403);
  });

  it('runs connection tests, tracks monthly usage & cost, and blocks execution at 100% quota', async () => {
    const ownerCookie = await signInWithGoogle('quota-owner@example.com', 'Quota Owner');
    const ws = await createWorkspace(ownerCookie, 'Quota Lab');

    // Set a tight 1,000-token monthly budget
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/ai/config`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        mode: AiConfigMode.Managed,
        provider: AiProviderId.Gemini,
        model: 'gemini-2.5-flash',
        monthlyTokenLimit: 1_000,
        expectedVersion: 0,
      })
      .expect(200);

    // Connection test passes
    const testOkRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/ai/config/test-connection`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({})
      .expect(200);
    const testOk: AiConnectionTestResultDto = testOkRes.body;
    expect(testOk.ok).toBe(true);

    // Connection test auth failure
    mockAiAdapter.setPingError(Object.assign(new Error('Invalid API key'), { statusCode: 401 }));
    const testFailRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/ai/config/test-connection`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        mode: AiConfigMode.ByoKey,
        provider: AiProviderId.OpenAi,
        model: 'gpt-4.1-mini',
        apiKey: 'sk-bad-draft-key-0000',
      })
      .expect(200);
    const failData: AiConnectionTestResultDto = testFailRes.body;
    expect(failData.ok).toBe(false);
    expect(failData.outcome).toBe(AiUsageOutcome.AuthError);
    mockAiAdapter.setPingError(null);

    // Run 850 tokens -> warning state (>= 80%)
    mockAiAdapter.enqueueResult({
      text: 'Result 1',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 600,
      completionTokens: 250,
      totalTokens: 850,
    });
    await aiExecution.generate({
      tenantId: ws.id,
      featureSource: AiFeatureSource.Copilot,
      messages: [{ role: 'user', content: 'مرحبا' }],
    });

    const warnUsageRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/ai/usage`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const warnUsage: MonthlyAiUsageSummaryDto = warnUsageRes.body;
    expect(warnUsage.totalTokens).toBe(850);
    expect(warnUsage.quotaStatus).toBe(AiQuotaStatus.Warning);
    expect(warnUsage.estimatedCostUsd).toBeGreaterThan(0);

    // Run 200 more tokens -> crosses 1,000 limit
    mockAiAdapter.enqueueResult({
      text: 'Result 2',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 150,
      completionTokens: 50,
      totalTokens: 200,
    });
    await aiExecution.generate({
      tenantId: ws.id,
      featureSource: AiFeatureSource.Messaging,
      messages: [{ role: 'user', content: 'السعر كام؟' }],
    });

    const callsBeforeBlocked = mockAiAdapter.calls.length;
    await expect(
      aiExecution.generate({
        tenantId: ws.id,
        featureSource: AiFeatureSource.Copilot,
        messages: [{ role: 'user', content: 'blocked request' }],
      }),
    ).rejects.toMatchObject({
      outcome: AiUsageOutcome.QuotaExceeded,
      errorCode: AuthErrorCode.AiQuotaExceeded,
    });

    // External provider was NOT called on the blocked request!
    expect(mockAiAdapter.calls.length).toBe(callsBeforeBlocked);

    const exceededRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/ai/usage`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const exceeded: MonthlyAiUsageSummaryDto = exceededRes.body;
    expect(exceeded.quotaStatus).toBe(AiQuotaStatus.Exceeded);
    expect(exceeded.breakdown.length).toBeGreaterThanOrEqual(2);
  });
});
