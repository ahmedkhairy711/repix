import { createHmac } from 'node:crypto';
import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import {
  AuthErrorCode,
  ChannelProviderKind,
  TenantRole,
  WebhookEventStatus,
} from '@repix/contracts';
import type {
  CreatedWorkspaceInvitationDto,
  WebhookEventListDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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
import { CHANNEL_PROVIDERS } from '../src/modules/channels/channel-provider.registry.js';
import { ChannelsService } from '../src/modules/channels/channels.service.js';
import { WEBHOOK_EVENT_HANDLER } from '../src/modules/webhook-events/webhook-event.handler.js';
import type { RoutedWebhookEvent } from '../src/modules/webhook-events/webhook-event.handler.js';
import {
  MAX_WEBHOOK_ATTEMPTS,
  WebhookEventQueue,
} from '../src/modules/webhook-events/webhook-event.queue.js';
import { WebhookEventsService } from '../src/modules/webhook-events/webhook-events.service.js';
import {
  FAKE_SIGNATURE_HEADER,
  FAKE_VERIFY_TOKEN,
  FAKE_WEBHOOK_SECRET,
  FakeChannelProvider,
} from './support/fake-channel-provider.js';

const CSRF_HEADER = { 'X-Repix-Client': 'web' } as const;
const ACTOR = { userId: null, requestId: null };
const WEBHOOK_PATH = '/api/v1/webhooks/whatsapp';
const CUSTOMER_TEXT = 'private customer text';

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

class RecordingHandler {
  readonly handled: RoutedWebhookEvent[] = [];
  failure: Error | null = null;

  handle(routed: RoutedWebhookEvent): Promise<void> {
    if (this.failure) {
      return Promise.reject(this.failure);
    }
    this.handled.push(routed);
    return Promise.resolve();
  }
}

const identityFor = (name: string): GoogleVerifiedIdentity => ({
  providerAccountId: `sub-${name}`,
  email: `${name}@example.eg`,
  emailVerified: true,
  fullName: name,
  avatarUrl: null,
});

const messageEvent = (id: string, account = 'account-1') => ({
  id,
  account,
  at: '2026-11-01T10:00:00.000Z',
  message: { id: `msg-${id}`, from: 'contact-1', type: 'text', text: CUSTOMER_TEXT },
});

describe('Webhook ingestion (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let channels: ChannelsService;
  let service: WebhookEventsService;
  let queue: WebhookEventQueue;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();
  const handler = new RecordingHandler();
  let authSeq = 0;

  async function signIn(name: string): Promise<string> {
    const startRes = await request(app.getHttpServer())
      .get('/api/v1/auth/google/start?lang=en')
      .expect(302);
    const stateCookie = extractNamedCookie(startRes.headers['set-cookie'], 'repix_oauth_state');
    const state = new URL(String(startRes.headers.location)).searchParams.get('state') ?? '';

    authSeq += 1;
    const code = `code-${name}-${String(authSeq)}`;
    fakeGoogle.registerCode(code, identityFor(name));

    const callbackRes = await request(app.getHttpServer())
      .get(
        `/api/v1/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`,
      )
      .set('Cookie', stateCookie)
      .expect(302);
    return extractNamedCookie(callbackRes.headers['set-cookie'], 'repix_session');
  }

  async function createOwner(
    name: string,
  ): Promise<{ cookie: string; workspace: WorkspaceSummaryDto }> {
    const cookie = await signIn(name);
    const res = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ name: `${name} workspace`, defaultLanguage: 'en', timezone: 'Africa/Cairo' })
      .expect(201);
    const workspace: WorkspaceSummaryDto = res.body;
    return { cookie, workspace };
  }

  async function addMember(
    ownerCookie: string,
    workspaceId: string,
    name: string,
    role: TenantRole,
  ): Promise<string> {
    const invite = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({ email: `${name}@example.eg`, role })
      .expect(201);
    const created: CreatedWorkspaceInvitationDto = invite.body;
    const token = new URL(created.inviteUrl).searchParams.get('token') ?? '';
    const cookie = await signIn(name);
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ token })
      .expect(200);
    return cookie;
  }

  async function connectChannel(tenantId: string, account = 'account-1') {
    return channels.connect(
      tenantId,
      {
        provider: ChannelProviderKind.WhatsApp,
        externalAccountId: account,
        displayName: 'Noor Clinic',
        credentials: { accessToken: 'valid-token' },
      },
      ACTOR,
    );
  }

  function postUnsigned() {
    return request(app.getHttpServer()).post(WEBHOOK_PATH).set('Content-Type', 'application/json');
  }

  function postSigned(payload: unknown) {
    const body = JSON.stringify(payload);
    return request(app.getHttpServer())
      .post(WEBHOOK_PATH)
      .set('Content-Type', 'application/json')
      .set(
        FAKE_SIGNATURE_HEADER,
        createHmac('sha256', FAKE_WEBHOOK_SECRET).update(body).digest('hex'),
      )
      .send(body);
  }

  async function storedEvent(externalEventId: string) {
    return prisma.webhookEvent.findFirstOrThrow({ where: { externalEventId } });
  }

  /** Stores an event with queueing off, so a test drives each attempt by hand. */
  async function storeWithoutQueue(id: string): Promise<string> {
    const spy = vi.spyOn(queue, 'enqueue').mockRejectedValueOnce(new Error('redis down'));
    await postSigned(messageEvent(id)).expect(200);
    spy.mockRestore();
    return (await storedEvent(id)).id;
  }

  async function exhaust(eventId: string): Promise<void> {
    handler.failure = new TypeError(CUSTOMER_TEXT);
    for (let attempt = 1; attempt < MAX_WEBHOOK_ATTEMPTS; attempt += 1) {
      // oxlint-disable-next-line no-await-in-loop -- attempts run in order
      await expect(service.processEvent(eventId)).rejects.toThrow(TypeError);
    }
    await service.processEvent(eventId);
    handler.failure = null;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GOOGLE_OAUTH_CLIENT)
      .useValue(fakeGoogle)
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .overrideProvider(CHANNEL_PROVIDERS)
      .useValue([new FakeChannelProvider(ChannelProviderKind.WhatsApp)])
      .overrideProvider(WEBHOOK_EVENT_HANDLER)
      .useValue(handler)
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app, ['http://localhost:5173']);
    await app.init();

    prisma = app.get(PrismaService);
    channels = app.get(ChannelsService);
    service = app.get(WebhookEventsService);
    queue = app.get(WebhookEventQueue);
  });

  beforeEach(async () => {
    throttlerStorage.reset();
    handler.failure = null;
    // Background jobs from the previous test must finish before its records are cleared.
    await prisma.webhookEvent.updateMany({
      where: { status: WebhookEventStatus.Received },
      data: { status: WebhookEventStatus.Processed },
    });
    await vi.waitFor(
      async () => {
        const inFlight = await prisma.webhookEvent.count({
          where: { status: WebhookEventStatus.Processing },
        });
        if (inFlight > 0) {
          throw new Error('Webhook events are still processing');
        }
      },
      { timeout: 10_000, interval: 50 },
    );
    handler.handled.length = 0;
    await prisma.webhookEvent.deleteMany();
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

  it('carries a signed event through real Redis to the handler', async () => {
    const { workspace } = await createOwner('owner');
    const channel = await connectChannel(workspace.id);

    await postSigned(messageEvent('evt-1')).expect(200, { received: true });

    await vi.waitFor(
      async () => {
        expect((await storedEvent('evt-1')).status).toBe(WebhookEventStatus.Processed);
      },
      { timeout: 10_000, interval: 100 },
    );
    expect(handler.handled).toHaveLength(1);
    expect(handler.handled[0]).toMatchObject({
      tenantId: workspace.id,
      channelId: channel.id,
      event: { externalEventId: 'evt-1', kind: 'message', text: CUSTOMER_TEXT },
    });
  });

  it('rejects missing and wrong signatures, and a body changed after signing', async () => {
    const { workspace } = await createOwner('owner');
    await connectChannel(workspace.id);
    const body = JSON.stringify(messageEvent('evt-1'));

    await postUnsigned().send(body).expect(401);
    await postUnsigned().set(FAKE_SIGNATURE_HEADER, 'abcd').send(body).expect(401);
    await postUnsigned()
      .set(
        FAKE_SIGNATURE_HEADER,
        createHmac('sha256', FAKE_WEBHOOK_SECRET).update(body).digest('hex'),
      )
      .send(`${body} `)
      .expect(401);

    await expect(prisma.webhookEvent.count()).resolves.toBe(0);
  });

  it('stores a redelivered event once and handles it once', async () => {
    const { workspace } = await createOwner('owner');
    await connectChannel(workspace.id);

    await postSigned(messageEvent('evt-1')).expect(200);
    await Promise.all([
      postSigned(messageEvent('evt-1')).expect(200),
      postSigned(messageEvent('evt-1')).expect(200),
    ]);

    await vi.waitFor(
      async () => {
        expect((await storedEvent('evt-1')).status).toBe(WebhookEventStatus.Processed);
      },
      { timeout: 10_000, interval: 100 },
    );
    await postSigned(messageEvent('evt-1')).expect(200);
    await service.processEvent((await storedEvent('evt-1')).id);

    await expect(prisma.webhookEvent.count()).resolves.toBe(1);
    expect(handler.handled).toHaveLength(1);
  });

  it('stores each event of a batch and skips known ones', async () => {
    const { workspace } = await createOwner('owner');
    await connectChannel(workspace.id);

    await postSigned({ events: [messageEvent('evt-1'), messageEvent('evt-2')] }).expect(200);
    await postSigned({ events: [messageEvent('evt-2'), messageEvent('evt-3')] }).expect(200);

    await expect(prisma.webhookEvent.count()).resolves.toBe(3);
  });

  it('routes each account to its own workspace', async () => {
    const a = await createOwner('owner-a');
    const b = await createOwner('owner-b');
    await connectChannel(a.workspace.id, 'account-a');
    await connectChannel(b.workspace.id, 'account-b');

    await postSigned({
      events: [messageEvent('evt-a', 'account-a'), messageEvent('evt-b', 'account-b')],
    }).expect(200);

    expect((await storedEvent('evt-a')).tenantId).toBe(a.workspace.id);
    expect((await storedEvent('evt-b')).tenantId).toBe(b.workspace.id);
  });

  it('keeps events for unknown and disconnected accounts without processing them', async () => {
    const { workspace } = await createOwner('owner');
    const channel = await connectChannel(workspace.id, 'account-gone');
    await channels.disconnect(workspace.id, channel.id, ACTOR);

    await postSigned({
      events: [messageEvent('evt-1', 'account-unknown'), messageEvent('evt-2', 'account-gone')],
    }).expect(200);

    const first = await storedEvent('evt-1');
    expect(first).toMatchObject({ status: WebhookEventStatus.Unroutable, tenantId: null });
    expect((await storedEvent('evt-2')).status).toBe(WebhookEventStatus.Unroutable);

    await service.processEvent(first.id);
    expect(handler.handled).toHaveLength(0);
  });

  it('stores a signed invalid payload once and acknowledges it', async () => {
    await postSigned({ unexpected: true }).expect(200);
    await postSigned({ unexpected: true }).expect(200);

    const events = await prisma.webhookEvent.findMany();
    expect(events).toHaveLength(1);
    expect(events[0]?.status).toBe(WebhookEventStatus.Invalid);
  });

  it('rejects malformed JSON without storing anything', async () => {
    await request(app.getHttpServer())
      .post(WEBHOOK_PATH)
      .set('Content-Type', 'application/json')
      .send('{not json')
      .expect(400);

    await expect(prisma.webhookEvent.count()).resolves.toBe(0);
  });

  it('acknowledges during a queue outage, and the sweep recovers the event', async () => {
    const { workspace } = await createOwner('owner');
    await connectChannel(workspace.id);

    const eventId = await storeWithoutQueue('evt-1');
    expect((await storedEvent('evt-1')).status).toBe(WebhookEventStatus.Received);
    expect(handler.handled).toHaveLength(0);

    await service.sweep(new Date(Date.now() + 61_000));

    await vi.waitFor(
      async () => {
        expect((await storedEvent('evt-1')).status).toBe(WebhookEventStatus.Processed);
      },
      { timeout: 10_000, interval: 100 },
    );
    expect(handler.handled.map((routed) => routed.event.externalEventId)).toEqual(['evt-1']);
    expect(eventId).toBeTruthy();
  });

  it('retries with an error name only, then fails for good at the attempt limit', async () => {
    const { workspace } = await createOwner('owner');
    await connectChannel(workspace.id);
    const eventId = await storeWithoutQueue('evt-1');

    handler.failure = new TypeError(CUSTOMER_TEXT);
    await expect(service.processEvent(eventId)).rejects.toThrow(TypeError);
    const retrying = await storedEvent('evt-1');
    expect(retrying).toMatchObject({
      status: WebhookEventStatus.Received,
      attempts: 1,
      lastErrorCode: 'TypeError',
    });

    for (let attempt = 2; attempt < MAX_WEBHOOK_ATTEMPTS; attempt += 1) {
      // oxlint-disable-next-line no-await-in-loop -- attempts run in order
      await expect(service.processEvent(eventId)).rejects.toThrow(TypeError);
    }
    await service.processEvent(eventId);
    const failed = await storedEvent('evt-1');
    expect(failed).toMatchObject({
      status: WebhookEventStatus.Failed,
      attempts: MAX_WEBHOOK_ATTEMPTS,
    });

    handler.failure = null;
    await service.processEvent(eventId);
    expect(handler.handled).toHaveLength(0);
  });

  it('recovers an event stuck in processing after a worker crash', async () => {
    const { workspace } = await createOwner('owner');
    await connectChannel(workspace.id);
    const eventId = await storeWithoutQueue('evt-1');
    await prisma.webhookEvent.update({
      where: { id: eventId },
      data: { status: WebhookEventStatus.Processing, attempts: 1 },
    });

    await service.sweep(new Date(Date.now() + 9 * 60_000));
    expect((await storedEvent('evt-1')).status).toBe(WebhookEventStatus.Processing);

    await service.sweep(new Date(Date.now() + 11 * 60_000));
    await vi.waitFor(
      async () => {
        expect((await storedEvent('evt-1')).status).toBe(WebhookEventStatus.Processed);
      },
      { timeout: 10_000, interval: 100 },
    );
  });

  it('lets Owner and Admin list and replay failed events, without payloads', async () => {
    const { cookie, workspace } = await createOwner('owner');
    await connectChannel(workspace.id);
    const admin = await addMember(cookie, workspace.id, 'admin', TenantRole.Admin);
    const eventId = await storeWithoutQueue('evt-1');
    await exhaust(eventId);

    const base = `/api/v1/workspaces/${workspace.id}/webhook-events`;
    const res = await request(app.getHttpServer())
      .get(`${base}/failed`)
      .set('Cookie', admin)
      .expect(200);
    const list: WebhookEventListDto = res.body;
    expect(list.items.map((item) => item.id)).toEqual([eventId]);
    expect(JSON.stringify(res.body)).not.toContain(CUSTOMER_TEXT);

    await request(app.getHttpServer())
      .post(`${base}/${eventId}/replay`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .expect(200);

    await vi.waitFor(
      async () => {
        expect((await storedEvent('evt-1')).status).toBe(WebhookEventStatus.Processed);
      },
      { timeout: 10_000, interval: 100 },
    );
    expect((await storedEvent('evt-1')).attempts).toBe(1);
    await expect(
      prisma.auditLog.count({ where: { action: AuditAction.WebhookEventReplayed } }),
    ).resolves.toBe(1);

    const again = await request(app.getHttpServer())
      .post(`${base}/${eventId}/replay`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .expect(409);
    expect(again.body.code).toBe(AuthErrorCode.WebhookEventNotReplayable);
  });

  it('denies Agents, signed-out users, and other workspaces', async () => {
    const a = await createOwner('owner-a');
    const b = await createOwner('owner-b');
    await connectChannel(a.workspace.id);
    const agent = await addMember(a.cookie, a.workspace.id, 'agent', TenantRole.Agent);
    const eventId = await storeWithoutQueue('evt-1');
    await exhaust(eventId);
    const server = app.getHttpServer();
    const base = `/api/v1/workspaces/${a.workspace.id}/webhook-events`;

    await request(server).get(`${base}/failed`).expect(401);
    await request(server).get(`${base}/failed`).set('Cookie', agent).expect(403);
    await request(server).get(`${base}/failed`).set('Cookie', b.cookie).expect(403);
    await request(server)
      .post(`${base}/${eventId}/replay`)
      .set('Cookie', agent)
      .set(CSRF_HEADER)
      .expect(403);
    await request(server)
      .post(`${base}/${eventId}/replay`)
      .set('Cookie', b.cookie)
      .set(CSRF_HEADER)
      .expect(403);

    const ownBase = `/api/v1/workspaces/${b.workspace.id}/webhook-events`;
    const own: WebhookEventListDto = (
      await request(server).get(`${ownBase}/failed`).set('Cookie', b.cookie).expect(200)
    ).body;
    expect(own.items).toEqual([]);
    const crossed = await request(server)
      .post(`${ownBase}/${eventId}/replay`)
      .set('Cookie', b.cookie)
      .set(CSRF_HEADER)
      .expect(404);
    expect(crossed.body.code).toBe(AuthErrorCode.WebhookEventNotFound);
    expect((await storedEvent('evt-1')).status).toBe(WebhookEventStatus.Failed);
  });

  it('answers subscription checks only for the right token, as plain text', async () => {
    const server = app.getHttpServer();
    const res = await request(server)
      .get(WEBHOOK_PATH)
      .query({ token: FAKE_VERIFY_TOKEN, challenge: 'challenge-1' })
      .expect(200);

    expect(res.text).toBe('challenge-1');
    expect(res.headers['content-type']).toContain('text/plain');
    await request(server).get(WEBHOOK_PATH).query({ token: 'wrong', challenge: 'x' }).expect(403);
  });

  it('returns 404 for unknown and unregistered providers', async () => {
    const server = app.getHttpServer();
    const responses = await Promise.all([
      request(server).post('/api/v1/webhooks/telegram').send({}),
      request(server).post('/api/v1/webhooks/messenger').send({}),
      request(server).get('/api/v1/webhooks/messenger'),
    ]);

    expect(responses.map((res) => res.status)).toEqual([404, 404, 404]);
  });
});
