import { createHmac } from 'node:crypto';
import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import {
  ChannelProviderKind,
  ChannelStatus,
  KnowledgeEntryType,
  TenantRole,
} from '@repix/contracts';
import type {
  ChannelDto,
  ConversationListDto,
  CreatedWorkspaceInvitationDto,
  SuggestAiReplyResultDto,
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
import { MessengerProvider } from '../src/modules/channels/providers/messenger/messenger.provider.js';
import { InboxAiReplyQueue } from '../src/modules/conversations/inbox-ai-reply.queue.js';
import { OutboundMessageQueue } from '../src/modules/conversations/outbound-message.queue.js';
import { WebhookEventQueue } from '../src/modules/webhook-events/webhook-event.queue.js';
import { WebhookEventsService } from '../src/modules/webhook-events/webhook-events.service.js';

const CSRF_HEADER = { 'X-Repix-Client': 'web' } as const;
const APP_SECRET = 'e2e-messenger-app-secret';
const VERIFY_TOKEN = 'e2e-messenger-verify-token';
const PAGE_ID = '880000000000001';
const CUSTOMER_PSID = '770000000000001';
const PAGE_TOKEN = 'EAA-secret-messenger-page-token-001';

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

describe('Messenger Channel Provider & Channels Management API (023) (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let webhooks: WebhookEventsService;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();
  const mockAiAdapter = new MockAiAdapter();
  const webhookQueueSpy = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const graphFetchStub = vi.fn<typeof fetch>((_input, init) => {
    const auth = new Headers(init?.headers).get('Authorization');
    if (auth !== `Bearer ${PAGE_TOKEN}`) {
      return Promise.resolve(
        new Response(JSON.stringify({ error: { code: 190, message: 'Invalid token' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }
    return Promise.resolve(
      new Response(
        JSON.stringify(
          init?.method === 'POST'
            ? { recipient_id: CUSTOMER_PSID, message_id: 'm_out_e2e_1' }
            : { id: PAGE_ID, name: 'Noor Clinic FB Page' },
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
  });

  const messengerProvider = new MessengerProvider(
    { appSecret: APP_SECRET, verifyToken: VERIFY_TOKEN, graphApiVersion: 'v25.0' },
    graphFetchStub,
  );
  let seq = 0;

  async function signIn(name: string): Promise<string> {
    seq += 1;
    const code = `code-msgr-${String(seq)}`;
    fakeGoogle.registerCode(code, {
      providerAccountId: `sub-msgr-${String(seq)}`,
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
      .send({ name: `${name} Clinic`, defaultLanguage: 'ar', timezone: 'Africa/Cairo' })
      .expect(201);
    const workspace: WorkspaceSummaryDto = wsRes.body;
    return { cookie, workspace };
  }

  async function addAgent(ownerCookie: string, workspaceId: string, name: string): Promise<string> {
    const inviteRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({ email: `${name}@example.eg`, role: TenantRole.Agent })
      .expect(201);
    const created: CreatedWorkspaceInvitationDto = inviteRes.body;
    const token = new URL(created.inviteUrl).searchParams.get('token') ?? '';
    const code = `code-agent-${String((seq += 1))}`;
    fakeGoogle.registerCode(code, {
      providerAccountId: `sub-agent-${String(seq)}`,
      email: `${name}@example.eg`,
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
    const agentCookie = extractNamedCookie(cb.headers['set-cookie'], 'repix_session');
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', agentCookie)
      .set(CSRF_HEADER)
      .send({ token })
      .expect(200);
    return agentCookie;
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
      .useValue([messengerProvider])
      .overrideProvider(WebhookEventQueue)
      .useValue({ enqueue: webhookQueueSpy })
      .overrideProvider(OutboundMessageQueue)
      .useValue({ enqueue: vi.fn<() => Promise<void>>().mockResolvedValue(undefined) })
      .overrideProvider(InboxAiReplyQueue)
      .useValue({ enqueue: vi.fn<() => Promise<void>>().mockResolvedValue(undefined) })
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app, ['http://localhost:5174']);
    await app.init();

    prisma = app.get(PrismaService);
    webhooks = app.get(WebhookEventsService);
  });

  beforeEach(async () => {
    throttlerStorage.reset();
    mockAiAdapter.reset();
    webhookQueueSpy.mockClear();
    graphFetchStub.mockClear();
    await prisma.aiUsageEvent.deleteMany();
    await prisma.tenantAiConfig.deleteMany();
    await prisma.knowledgeEntry.deleteMany();
    await prisma.webhookEvent.deleteMany();
    await prisma.leadActivity.deleteMany();
    await prisma.lead.deleteMany();
    await prisma.message.deleteMany();
    await prisma.conversationReadState.deleteMany();
    await prisma.conversation.deleteMany();
    await prisma.contact.deleteMany();
    await prisma.channelCredential.deleteMany();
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

  it('verifies Messenger webhook subscription, ingests signed Page message into Inbox, and drafts grounded AI reply', async () => {
    // 1. Subscription verification
    const challengeRes = await request(app.getHttpServer())
      .get(
        `/api/v1/webhooks/messenger?hub.mode=subscribe&hub.verify_token=${VERIFY_TOKEN}&hub.challenge=msgr_ok_123`,
      )
      .expect(200);
    expect(challengeRes.text).toBe('msgr_ok_123');

    await request(app.getHttpServer())
      .get('/api/v1/webhooks/messenger?hub.mode=subscribe&hub.verify_token=bad&hub.challenge=x')
      .expect(403);

    // 2. Owner connects Messenger Page via HTTP API; Agent is forbidden; Cross-tenant is forbidden
    const { cookie, workspace } = await createOwner('Noor');
    const agentCookie = await addAgent(cookie, workspace.id, 'agent-msgr');
    const other = await createOwner('Rival');

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/channels`)
      .set('Cookie', agentCookie)
      .set(CSRF_HEADER)
      .send({
        provider: ChannelProviderKind.Messenger,
        externalAccountId: PAGE_ID,
        displayName: 'Unauthorized',
        accessToken: PAGE_TOKEN,
      })
      .expect(403);

    const connectRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/channels`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({
        provider: ChannelProviderKind.Messenger,
        externalAccountId: PAGE_ID,
        displayName: 'Noor Clinic Messenger',
        accessToken: PAGE_TOKEN,
      })
      .expect(201);
    const channel: ChannelDto = connectRes.body;
    expect(channel.provider).toBe(ChannelProviderKind.Messenger);
    expect(channel.status).toBe(ChannelStatus.Connected);
    expect(JSON.stringify(connectRes.body)).not.toContain(PAGE_TOKEN);

    // 3. Health refresh works for Owner and rejects cross-tenant caller
    const refreshRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/channels/${channel.id}/refresh`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .expect(200);
    expect(refreshRes.body.status).toBe(ChannelStatus.Connected);
    expect(refreshRes.body.lastCheckedAt).toBeTruthy();

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/channels/${channel.id}/refresh`)
      .set('Cookie', other.cookie)
      .set(CSRF_HEADER)
      .expect(403);

    // 4. Signed Meta Messenger webhook -> fast 200 -> processed into Inbox conversation
    const payload = {
      object: 'page',
      entry: [
        {
          id: PAGE_ID,
          time: Date.now(),
          messaging: [
            {
              sender: { id: CUSTOMER_PSID },
              recipient: { id: PAGE_ID },
              timestamp: Date.now(),
              message: { mid: 'm_e2e_in_1', text: 'بكام تنظيف الأسنان؟' },
            },
          ],
        },
      ],
    };
    const rawBody = JSON.stringify(payload);
    const sig = `sha256=${createHmac('sha256', APP_SECRET).update(rawBody).digest('hex')}`;

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/messenger')
      .set('Content-Type', 'application/json')
      .set('x-hub-signature-256', 'sha256=deadbeef')
      .send(rawBody)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/messenger')
      .set('Content-Type', 'application/json')
      .set('x-hub-signature-256', sig)
      .send(rawBody)
      .expect(200);

    const storedWebhook = await prisma.webhookEvent.findFirstOrThrow({
      where: { provider: ChannelProviderKind.Messenger },
    });
    await webhooks.processEvent(storedWebhook.id);

    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspace.id}/conversations`)
      .set('Cookie', cookie)
      .expect(200);
    const list: ConversationListDto = listRes.body;
    expect(list.items).toHaveLength(1);
    expect(list.items[0]?.channel.provider).toBe(ChannelProviderKind.Messenger);
    const conversationId = list.items[0]?.id ?? '';

    // 5. Approve Knowledge Entry & verify Grounded AI Reply works on Messenger thread
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/knowledge`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({
        type: KnowledgeEntryType.Service,
        approve: true,
        content: {
          name: 'تنظيف الأسنان',
          description: 'تنظيف وتلميع كامل',
          group: 'أسنان',
          durationMinutes: 45,
          price: { kind: 'fixed', amountMinor: 60000 },
        },
      })
      .expect(201);

    mockAiAdapter.enqueueResult({
      text: 'سعر تنظيف الأسنان 600 جنيه.',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 100,
      completionTokens: 15,
      totalTokens: 115,
    });

    const suggestRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/conversations/${conversationId}/ai-suggest`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({})
      .expect(200);
    const suggestion: SuggestAiReplyResultDto = suggestRes.body;
    expect(suggestion.grounded).toBe(true);
    expect(suggestion.suggestedReply).toContain('600');

    // 6. Disconnect wipes credentials and blocks cross-tenant disconnect
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${other.workspace.id}/channels/${channel.id}`)
      .set('Cookie', other.cookie)
      .set(CSRF_HEADER)
      .expect(404);

    const disconnectRes = await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${workspace.id}/channels/${channel.id}`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .expect(200);
    expect(disconnectRes.body.status).toBe(ChannelStatus.Disconnected);
    await expect(prisma.channelCredential.count()).resolves.toBe(0);
  });
});
