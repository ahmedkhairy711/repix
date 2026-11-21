import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import {
  AiConfigMode,
  AiFeatureSource,
  AiHandoffReason,
  AiPauseReason,
  AiProviderId,
  AuthErrorCode,
  ChannelProviderKind,
  KnowledgeEntryType,
} from '@repix/contracts';
import type {
  ConversationSummaryDto,
  SuggestAiReplyResultDto,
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
import { AI_PROVIDER_FACTORY } from '../src/modules/ai/ai-provider.port.js';
import { MockAiAdapter } from '../src/modules/ai/providers/mock-ai.adapter.js';
import { GOOGLE_OAUTH_CLIENT } from '../src/modules/auth/google/google-oauth.client.js';
import type {
  GoogleAuthorizationUrlParams,
  GoogleExchangeCodeParams,
  GoogleOAuthClient,
  GoogleVerifiedIdentity,
} from '../src/modules/auth/google/google-oauth.client.js';
import { CHANNEL_PROVIDERS } from '../src/modules/channels/channel-provider.registry.js';
import { ChannelsService } from '../src/modules/channels/channels.service.js';
import type { NormalizedMessageEvent } from '../src/modules/channels/contracts/channel-provider.js';
import { ConversationIngestionService } from '../src/modules/conversations/conversation-ingestion.service.js';
import { InboxAiAutoReplyService } from '../src/modules/conversations/inbox-ai-auto-reply.service.js';
import { InboxAiReplyQueue } from '../src/modules/conversations/inbox-ai-reply.queue.js';
import { OutboundMessageQueue } from '../src/modules/conversations/outbound-message.queue.js';
import { FakeChannelProvider } from './support/fake-channel-provider.js';

const CSRF_HEADER = { 'X-Repix-Client': 'web' } as const;
const ACTOR = { userId: null, requestId: null };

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

function inbound(
  customer: string,
  id: string,
  text: string,
  externalAccountId: string,
): NormalizedMessageEvent {
  return {
    kind: 'message',
    provider: ChannelProviderKind.WhatsApp,
    externalEventId: id,
    externalAccountId,
    externalMessageId: id,
    externalConversationId: customer,
    externalContactId: customer,
    contactDisplayName: `Customer ${customer}`,
    direction: 'inbound',
    messageType: 'text',
    text,
    attachments: [],
    occurredAt: new Date(),
  };
}

describe('Inbox Grounded AI Reply (021-inbox-grounded-ai-reply) (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let channels: ChannelsService;
  let ingestion: ConversationIngestionService;
  let autoReply: InboxAiAutoReplyService;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();
  const mockAiAdapter = new MockAiAdapter();
  const provider = new FakeChannelProvider(ChannelProviderKind.WhatsApp);
  const outboundEnqueueSpy = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const aiReplyEnqueueSpy = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  let seq = 0;

  async function signIn(name: string): Promise<string> {
    seq += 1;
    const code = `code-inbox-ai-${String(seq)}`;
    fakeGoogle.registerCode(code, {
      providerAccountId: `sub-inbox-ai-${String(seq)}`,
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

  async function createWorkspaceWithConversation(
    name: string,
    accountId: string,
    inboundText: string,
  ) {
    const cookie = await signIn(name);
    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ name: `${name} Clinic`, defaultLanguage: 'ar', timezone: 'Africa/Cairo' })
      .expect(201);
    const workspace: WorkspaceSummaryDto = wsRes.body;

    const channel = await channels.connect(
      workspace.id,
      {
        provider: ChannelProviderKind.WhatsApp,
        externalAccountId: accountId,
        displayName: `${name} WhatsApp`,
        credentials: { accessToken: 'valid-token' },
      },
      ACTOR,
    );

    await ingestion.handle({
      tenantId: workspace.id,
      channelId: channel.id,
      event: inbound('201000000011', `${accountId}-msg-1`, inboundText, accountId),
    });

    const conversation = await prisma.conversation.findFirstOrThrow({
      where: { tenantId: workspace.id },
    });

    return {
      cookie,
      workspace,
      channel,
      conversationId: conversation.id,
      version: conversation.version,
    };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GOOGLE_OAUTH_CLIENT)
      .useValue(fakeGoogle)
      .overrideProvider(AI_PROVIDER_FACTORY)
      .useValue({ create: () => mockAiAdapter })
      .overrideProvider(CHANNEL_PROVIDERS)
      .useValue([provider])
      .overrideProvider(OutboundMessageQueue)
      .useValue({ enqueue: outboundEnqueueSpy })
      .overrideProvider(InboxAiReplyQueue)
      .useValue({ enqueue: aiReplyEnqueueSpy })
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app, ['http://localhost:5174']);
    await app.init();

    prisma = app.get(PrismaService);
    channels = app.get(ChannelsService);
    ingestion = app.get(ConversationIngestionService);
    autoReply = app.get(InboxAiAutoReplyService);
  });

  beforeEach(async () => {
    throttlerStorage.reset();
    mockAiAdapter.reset();
    outboundEnqueueSpy.mockClear();
    aiReplyEnqueueSpy.mockClear();
    await prisma.leadActivity.deleteMany();
    await prisma.lead.deleteMany();
    await prisma.aiUsageEvent.deleteMany();
    await prisma.tenantAiConfig.deleteMany();
    await prisma.knowledgeEntry.deleteMany();
    await prisma.message.deleteMany();
    await prisma.conversationReadState.deleteMany();
    await prisma.conversation.deleteMany();
    await prisma.contact.deleteMany();
    await prisma.channel.deleteMany();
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

  it('drafts a grounded reply using approved knowledge, cites sources, and meters messaging AI usage', async () => {
    const { cookie, workspace, conversationId, version } = await createWorkspaceWithConversation(
      'Noor',
      'wa-acct-1',
      'بكام تنظيف الأسنان؟ رقمي 01099887766',
    );

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/knowledge`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({
        type: KnowledgeEntryType.Service,
        approve: true,
        content: {
          name: 'تنظيف الأسنان',
          description: 'تنظيف جير وتلميع كامل',
          group: 'أسنان',
          durationMinutes: 45,
          price: { kind: 'fixed', amountMinor: 60000 },
        },
      })
      .expect(201);

    mockAiAdapter.enqueueResult({
      text: 'أهلاً بحضرتك! سعر تنظيف الأسنان 600 جنيه ومدة الجلسة 45 دقيقة.',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 150,
      completionTokens: 28,
      totalTokens: 178,
    });

    const res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/conversations/${conversationId}/ai-suggest`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ expectedVersion: version })
      .expect(200);

    const body: SuggestAiReplyResultDto = res.body;
    expect(body.grounded).toBe(true);
    expect(body.handoffRecommended).toBe(false);
    expect(body.handoffReason).toBe(AiHandoffReason.None);
    expect(body.suggestedReply).toContain('600');
    expect(body.sources).toHaveLength(1);
    expect(body.sources[0]?.title).toBe('تنظيف الأسنان');
    expect(body.extractedLeadSignals.phone).toBe('01099887766');
    expect(mockAiAdapter.calls).toHaveLength(1);

    const usage = await prisma.aiUsageEvent.findMany({
      where: { tenantId: workspace.id, featureSource: AiFeatureSource.Messaging },
    });
    expect(usage).toHaveLength(1);
    expect(usage[0]?.totalTokens).toBe(178);
  });

  it('fails closed without calling AI when knowledge entry is still draft (not approved)', async () => {
    const { cookie, workspace, conversationId } = await createWorkspaceWithConversation(
      'DraftOnly',
      'wa-acct-2',
      'بكام تنظيف الأسنان؟',
    );

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/knowledge`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({
        type: KnowledgeEntryType.Service,
        approve: false,
        content: {
          name: 'تنظيف الأسنان',
          description: null,
          group: null,
          durationMinutes: 30,
          price: { kind: 'fixed', amountMinor: 50000 },
        },
      })
      .expect(201);

    const res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/conversations/${conversationId}/ai-suggest`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({})
      .expect(200);

    const body: SuggestAiReplyResultDto = res.body;
    expect(body.grounded).toBe(false);
    expect(body.handoffRecommended).toBe(true);
    expect(body.handoffReason).toBe(AiHandoffReason.NoGroundedKnowledge);
    expect(body.suggestedReply).toBeNull();
    expect(mockAiAdapter.calls).toHaveLength(0);
  });

  it('recommends human handoff immediately without calling AI when customer requests a human', async () => {
    const { cookie, workspace, conversationId } = await createWorkspaceWithConversation(
      'Handoff',
      'wa-acct-3',
      'عايز أكلم موظف لو سمحت',
    );

    const res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/conversations/${conversationId}/ai-suggest`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({})
      .expect(200);

    const body: SuggestAiReplyResultDto = res.body;
    expect(body.handoffRecommended).toBe(true);
    expect(body.handoffReason).toBe(AiHandoffReason.CustomerRequestedHuman);
    expect(body.suggestedReply).toBeNull();
    expect(mockAiAdapter.calls).toHaveLength(0);
  });

  it('returns 409 Conflict when expectedVersion is stale and enforces strict cross-tenant isolation', async () => {
    const tenantA = await createWorkspaceWithConversation(
      'TenantA',
      'wa-acct-a',
      'What are your hours?',
    );
    const tenantB = await createWorkspaceWithConversation('TenantB', 'wa-acct-b', 'Hello from B');

    // Stale expectedVersion -> 409 Conflict
    const staleRes = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${tenantA.workspace.id}/conversations/${tenantA.conversationId}/ai-suggest`,
      )
      .set('Cookie', tenantA.cookie)
      .set(CSRF_HEADER)
      .send({ expectedVersion: tenantA.version + 99 })
      .expect(409);
    expect(staleRes.body.code).toBe(AuthErrorCode.ConversationVersionConflict);

    // Cross-tenant: Tenant B member trying to access Tenant A's workspace -> 403
    await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${tenantA.workspace.id}/conversations/${tenantA.conversationId}/ai-suggest`,
      )
      .set('Cookie', tenantB.cookie)
      .set(CSRF_HEADER)
      .send({})
      .expect(403);

    // Cross-tenant: Tenant B member passing Tenant A's conversationId under Tenant B's workspace -> 404
    await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${tenantB.workspace.id}/conversations/${tenantA.conversationId}/ai-suggest`,
      )
      .set('Cookie', tenantB.cookie)
      .set(CSRF_HEADER)
      .send({})
      .expect(404);
  });

  it('runs opt-in auto-reply end-to-end, captures lead phone, stops on human takeover, and supports pause/resume with RBAC + tenant isolation', async () => {
    const { cookie, workspace, conversationId } = await createWorkspaceWithConversation(
      'AutoClinic',
      'wa-acct-auto',
      'بكام تنظيف الأسنان؟ كلموني على 01055443322',
    );
    const otherTenant = await createWorkspaceWithConversation(
      'OtherClinic',
      'wa-acct-other',
      'Hello',
    );

    // 1. Default config has autoReplyEnabled = false
    const initialCfgRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspace.id}/ai/config`)
      .set('Cookie', cookie)
      .expect(200);
    const initialCfg: WorkspaceAiConfigDto = initialCfgRes.body;
    expect(initialCfg.autoReplyEnabled).toBe(false);

    // 2. Enable autoReplyEnabled via PATCH /ai/config
    const updatedCfgRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspace.id}/ai/config`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({
        mode: AiConfigMode.Managed,
        provider: AiProviderId.Gemini,
        model: initialCfg.model,
        monthlyTokenLimit: initialCfg.monthlyTokenLimit,
        autoReplyEnabled: true,
        expectedVersion: initialCfg.version,
      })
      .expect(200);
    const updatedCfg: WorkspaceAiConfigDto = updatedCfgRes.body;
    expect(updatedCfg.autoReplyEnabled).toBe(true);

    // 3. Approve a Knowledge Entry so auto-reply is strictly grounded
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/knowledge`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({
        type: KnowledgeEntryType.Service,
        approve: true,
        content: {
          name: 'تنظيف الأسنان',
          description: 'تنظيف وتلميع',
          group: 'أسنان',
          durationMinutes: 45,
          price: { kind: 'fixed', amountMinor: 60000 },
        },
      })
      .expect(201);

    mockAiAdapter.enqueueResult({
      text: 'سعر تنظيف الأسنان 600 جنيه ومدة الجلسة 45 دقيقة.',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 120,
      completionTokens: 20,
      totalTokens: 140,
    });

    const inboundMsg = await prisma.message.findFirstOrThrow({
      where: { tenantId: workspace.id, conversationId, direction: 'inbound' },
    });

    // 4. Process inbound auto-reply: stores AI outbound message, queues delivery, and captures Lead phone
    const outcome = await autoReply.processInboundMessage(
      workspace.id,
      conversationId,
      inboundMsg.id,
    );
    expect(outcome).toMatchObject({ status: 'replied', leadCaptured: true });
    expect(outboundEnqueueSpy).toHaveBeenCalledTimes(1);

    const aiMessage = await prisma.message.findFirstOrThrow({
      where: { tenantId: workspace.id, conversationId, source: 'ai' },
    });
    expect(aiMessage.text).toContain('600');

    const capturedLead = await prisma.lead.findUnique({ where: { conversationId } });
    expect(capturedLead?.interest).toContain('01055443322');

    // 5. Idempotency: reprocessing the same inboundMessageId skips cleanly
    const repeatOutcome = await autoReply.processInboundMessage(
      workspace.id,
      conversationId,
      inboundMsg.id,
    );
    expect(repeatOutcome).toEqual({ status: 'skipped', reason: 'already_replied' });

    // 6. Human agent sends a manual reply -> immediately pauses AI (agent_takeover)
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/conversations/${conversationId}/messages`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ text: 'أنا معاك شخصياً دلوقتي', clientMessageId: crypto.randomUUID() })
      .expect(201);

    const pausedConv = await prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
    });
    expect(pausedConv.aiPausedAt).not.toBeNull();
    expect(pausedConv.aiPauseReason).toBe(AiPauseReason.AgentTakeover);

    // 7. Resume AI via PATCH :conversationId/ai-state with version check
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspace.id}/conversations/${conversationId}/ai-state`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ aiPaused: false, expectedVersion: pausedConv.version + 10 })
      .expect(409);

    const resumedRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspace.id}/conversations/${conversationId}/ai-state`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ aiPaused: false, expectedVersion: pausedConv.version })
      .expect(200);
    const resumedSummary: ConversationSummaryDto = resumedRes.body;
    expect(resumedSummary.aiPaused).toBe(false);
    expect(resumedSummary.aiPauseReason).toBeNull();

    // 8. Cross-tenant isolation on ai-state endpoint
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspace.id}/conversations/${conversationId}/ai-state`)
      .set('Cookie', otherTenant.cookie)
      .set(CSRF_HEADER)
      .send({ aiPaused: true, expectedVersion: resumedSummary.version })
      .expect(403);
  });
});
