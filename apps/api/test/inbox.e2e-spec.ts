import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { AuthErrorCode, ChannelProviderKind, TenantRole } from '@repix/contracts';
import type {
  ConversationDetailDto,
  ConversationListDto,
  ConversationSummaryDto,
  CreatedWorkspaceInvitationDto,
  MessageDto,
  UnreadSummaryDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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
import { CHANNEL_PROVIDERS } from '../src/modules/channels/channel-provider.registry.js';
import { ChannelsService } from '../src/modules/channels/channels.service.js';
import type { NormalizedMessageEvent } from '../src/modules/channels/contracts/channel-provider.js';
import { ConversationIngestionService } from '../src/modules/conversations/conversation-ingestion.service.js';
import { OutboundMessageQueue } from '../src/modules/conversations/outbound-message.queue.js';
import { OutboundMessagesService } from '../src/modules/conversations/outbound-messages.service.js';
import { FAKE_MEDIA_BYTES, FakeChannelProvider } from './support/fake-channel-provider.js';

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

const identityFor = (name: string): GoogleVerifiedIdentity => ({
  providerAccountId: `sub-${name}`,
  email: `${name}@example.eg`,
  emailVerified: true,
  fullName: name,
  avatarUrl: null,
});

function inbound(
  customer: string,
  id: string,
  overrides: Partial<NormalizedMessageEvent> = {},
): NormalizedMessageEvent {
  return {
    kind: 'message',
    provider: ChannelProviderKind.WhatsApp,
    externalEventId: id,
    externalAccountId: 'account-1',
    externalMessageId: id,
    externalConversationId: customer,
    externalContactId: customer,
    contactDisplayName: `Customer ${customer}`,
    direction: 'inbound',
    messageType: 'text',
    text: `hello from ${customer}`,
    attachments: [],
    occurredAt: new Date(),
    ...overrides,
  };
}

const base = (workspaceId: string) => `/api/v1/workspaces/${workspaceId}/conversations`;
const attachmentPath = (workspaceId: string, conversationId: string, id: string, index: number) =>
  `${base(workspaceId)}/${conversationId}/messages/${id}/attachments/${String(index)}`;
const replyBody = () => ({ text: 'hello', clientMessageId: crypto.randomUUID() });

describe('Unified inbox (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let channels: ChannelsService;
  let ingestion: ConversationIngestionService;
  let outbound: OutboundMessagesService;
  let queue: OutboundMessageQueue;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();
  const provider = new FakeChannelProvider(ChannelProviderKind.WhatsApp);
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

  /** A workspace with a connected channel and one conversation from `customer-1`. */
  async function setup(name: string, account = 'account-1', accessToken = 'valid-token') {
    const cookie = await signIn(name);
    const res = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ name: `${name} workspace`, defaultLanguage: 'en', timezone: 'Africa/Cairo' })
      .expect(201);
    const workspace: WorkspaceSummaryDto = res.body;
    const channel = await channels.connect(
      workspace.id,
      {
        provider: ChannelProviderKind.WhatsApp,
        externalAccountId: account,
        displayName: 'Noor WhatsApp',
        credentials: { accessToken },
      },
      ACTOR,
    );
    const target = { tenantId: workspace.id, channelId: channel.id };
    await ingestion.handle({
      ...target,
      event: inbound('customer-1', `${name}-in-1`, { externalAccountId: account }),
    });
    const conversation = await prisma.conversation.findFirstOrThrow({
      where: { tenantId: workspace.id },
    });
    return { cookie, workspace, channel, target, conversationId: conversation.id };
  }

  async function addMember(ownerCookie: string, workspaceId: string, name: string) {
    const invite = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({ email: `${name}@example.eg`, role: TenantRole.Agent })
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

  function send(cookie: string, workspaceId: string, conversationId: string, body: object) {
    return request(app.getHttpServer())
      .post(`${base(workspaceId)}/${conversationId}/messages`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send(body);
  }

  async function waitForDelivery(messageId: string, status: string) {
    await vi.waitFor(
      async () => {
        const message = await prisma.message.findUniqueOrThrow({ where: { id: messageId } });
        expect(message.deliveryStatus).toBe(status);
      },
      { timeout: 10_000, interval: 100 },
    );
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GOOGLE_OAUTH_CLIENT)
      .useValue(fakeGoogle)
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .overrideProvider(CHANNEL_PROVIDERS)
      .useValue([provider])
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app, ['http://localhost:5173']);
    await app.init();

    prisma = app.get(PrismaService);
    channels = app.get(ChannelsService);
    ingestion = app.get(ConversationIngestionService);
    outbound = app.get(OutboundMessagesService);
    queue = app.get(OutboundMessageQueue);
  });

  beforeEach(async () => {
    throttlerStorage.reset();
    provider.sent.length = 0;
    provider.queuedSendResults.length = 0;
    await vi.waitFor(
      async () => {
        const sending = await prisma.message.count({ where: { sendingAt: { not: null } } });
        if (sending > 0) {
          throw new Error('Replies are still sending');
        }
      },
      { timeout: 10_000, interval: 50 },
    );
    await prisma.message.updateMany({
      where: { deliveryStatus: 'pending' },
      data: { deliveryStatus: 'failed' },
    });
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

  it('lists open conversations newest first, with search, status filter, and paging', async () => {
    const { cookie, workspace, target, conversationId } = await setup('owner');
    await ingestion.handle({ ...target, event: inbound('customer-2', 'in-2') });
    await prisma.conversation.updateMany({
      where: { id: conversationId },
      data: { lastMessageAt: new Date(Date.now() - 60_000) },
    });

    const list: ConversationListDto = (
      await request(app.getHttpServer()).get(base(workspace.id)).set('Cookie', cookie).expect(200)
    ).body;
    expect(list.items.map((item) => item.contact.externalContactId)).toEqual([
      'customer-2',
      'customer-1',
    ]);
    expect(list.items[0]).toMatchObject({
      status: 'open',
      replyWindowOpen: true,
      channel: { provider: 'whatsapp', displayName: 'Noor WhatsApp' },
      lastMessage: { text: 'hello from customer-2', direction: 'inbound' },
    });
    expect(list.nextCursor).toBeNull();

    const searched: ConversationListDto = (
      await request(app.getHttpServer())
        .get(base(workspace.id))
        .query({ q: 'CUSTOMER CUSTOMER-1' })
        .set('Cookie', cookie)
        .expect(200)
    ).body;
    expect(searched.items.map((item) => item.id)).toEqual([conversationId]);

    const closed: ConversationListDto = (
      await request(app.getHttpServer())
        .get(base(workspace.id))
        .query({ status: 'closed' })
        .set('Cookie', cookie)
        .expect(200)
    ).body;
    expect(closed.items).toEqual([]);

    await request(app.getHttpServer())
      .get(base(workspace.id))
      .query({ cursor: 'not-a-cursor' })
      .set('Cookie', cookie)
      .expect(400);
  });

  it('pages through more than one page without repeats', async () => {
    const { cookie, workspace, target } = await setup('owner');
    await Promise.all(
      Array.from({ length: 31 }, (_unused, index) =>
        ingestion.handle({
          ...target,
          event: inbound(`bulk-${String(index)}`, `bulk-in-${String(index)}`, {
            occurredAt: new Date(Date.now() - index * 1000),
          }),
        }),
      ),
    );

    const first: ConversationListDto = (
      await request(app.getHttpServer()).get(base(workspace.id)).set('Cookie', cookie).expect(200)
    ).body;
    expect(first.items).toHaveLength(30);
    expect(first.nextCursor).not.toBeNull();
    const second: ConversationListDto = (
      await request(app.getHttpServer())
        .get(base(workspace.id))
        .query({ cursor: first.nextCursor })
        .set('Cookie', cookie)
        .expect(200)
    ).body;

    const ids = [...first.items, ...second.items].map((item) => item.id);
    expect(new Set(ids).size).toBe(32);
    expect(second.nextCursor).toBeNull();
  });

  it('shows a conversation thread oldest first', async () => {
    const { cookie, workspace, target, conversationId } = await setup('owner');
    await ingestion.handle({
      ...target,
      event: inbound('customer-1', 'in-2', {
        text: 'second',
        occurredAt: new Date(Date.now() + 1000),
      }),
    });

    const detail: ConversationDetailDto = (
      await request(app.getHttpServer())
        .get(`${base(workspace.id)}/${conversationId}`)
        .set('Cookie', cookie)
        .expect(200)
    ).body;

    expect(detail.conversation.id).toBe(conversationId);
    expect(detail.messages.map((message) => message.text)).toEqual([
      'hello from customer-1',
      'second',
    ]);
  });

  it('sends a reply through the queue, once per client message ID, and tracks delivery', async () => {
    const { cookie, workspace, target, conversationId } = await setup('owner');
    const body = { text: '  We open at 10.  ', clientMessageId: crypto.randomUUID() };

    const created: MessageDto = (await send(cookie, workspace.id, conversationId, body).expect(201))
      .body;
    expect(created).toMatchObject({
      direction: 'outbound',
      source: 'agent',
      text: 'We open at 10.',
      deliveryStatus: 'pending',
      sentByName: 'owner',
    });
    const repeated: MessageDto = (
      await send(cookie, workspace.id, conversationId, body).expect(201)
    ).body;
    expect(repeated.id).toBe(created.id);

    await waitForDelivery(created.id, 'sent');
    expect(provider.sent).toHaveLength(1);
    expect(provider.sent[0]).toMatchObject({
      externalContactId: 'customer-1',
      text: 'We open at 10.',
      idempotencyKey: created.id,
    });

    await ingestion.handle({
      ...target,
      event: {
        kind: 'status',
        provider: ChannelProviderKind.WhatsApp,
        externalEventId: `sent-${created.id}:delivered`,
        externalAccountId: 'account-1',
        externalMessageId: `sent-${created.id}`,
        status: 'delivered',
        errorCode: null,
        occurredAt: new Date(),
      },
    });
    await waitForDelivery(created.id, 'delivered');
  });

  it('marks a permanently rejected reply failed and lets it be sent again', async () => {
    const { cookie, workspace, conversationId } = await setup(
      'owner',
      'account-1',
      'expired-token',
    );
    const created: MessageDto = (
      await send(cookie, workspace.id, conversationId, {
        text: 'hello',
        clientMessageId: crypto.randomUUID(),
      }).expect(201)
    ).body;
    await waitForDelivery(created.id, 'failed');
    await expect(
      prisma.message.findUniqueOrThrow({ where: { id: created.id } }),
    ).resolves.toMatchObject({ deliveryErrorCode: 'E_TOKEN_EXPIRED' });

    provider.queuedSendResults.push({ outcome: 'sent', externalMessageId: 'wamid.retry' });
    const retried: MessageDto = (
      await request(app.getHttpServer())
        .post(`${base(workspace.id)}/${conversationId}/messages/${created.id}/retry`)
        .set('Cookie', cookie)
        .set(CSRF_HEADER)
        .expect(200)
    ).body;
    expect(retried.deliveryStatus).toBe('pending');
    await waitForDelivery(created.id, 'sent');

    const again = await request(app.getHttpServer())
      .post(`${base(workspace.id)}/${conversationId}/messages/${created.id}/retry`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .expect(409);
    expect(again.body.code).toBe(AuthErrorCode.MessageNotRetryable);
  });

  it('keeps a reply pending through temporary failures and fails it at the limit', async () => {
    const { cookie, workspace, conversationId } = await setup('owner');
    const spy = vi.spyOn(queue, 'enqueue').mockRejectedValue(new Error('redis down'));
    const created: MessageDto = (
      await send(cookie, workspace.id, conversationId, {
        text: 'hello',
        clientMessageId: crypto.randomUUID(),
      }).expect(201)
    ).body;
    spy.mockRestore();

    const temporary = { outcome: 'failed' as const, retryable: true, errorCode: 'HTTP_503' };
    provider.queuedSendResults.push(temporary, temporary, temporary, temporary, temporary);
    for (let attempt = 1; attempt < 5; attempt += 1) {
      // oxlint-disable-next-line no-await-in-loop -- attempts run in order
      await expect(outbound.send(created.id)).rejects.toThrow('HTTP_503');
    }
    await expect(
      prisma.message.findUniqueOrThrow({ where: { id: created.id } }),
    ).resolves.toMatchObject({ deliveryStatus: 'pending', sendAttempts: 4, sendingAt: null });

    await outbound.send(created.id);
    await expect(
      prisma.message.findUniqueOrThrow({ where: { id: created.id } }),
    ).resolves.toMatchObject({ deliveryStatus: 'failed', deliveryErrorCode: 'HTTP_503' });
  });

  it('refuses replies after the reply window and on disconnected channels', async () => {
    const { cookie, workspace, channel, conversationId } = await setup('owner');
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { lastInboundAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
    });

    const closed = await send(cookie, workspace.id, conversationId, replyBody()).expect(422);
    expect(closed.body.code).toBe(AuthErrorCode.ReplyWindowClosed);

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { lastInboundAt: new Date() },
    });
    await channels.disconnect(workspace.id, channel.id, ACTOR);
    const disconnected = await send(cookie, workspace.id, conversationId, replyBody()).expect(409);
    expect(disconnected.body.code).toBe(AuthErrorCode.ChannelUnavailable);

    await send(cookie, workspace.id, conversationId, {
      text: '   ',
      clientMessageId: crypto.randomUUID(),
    }).expect(400);
    await expect(prisma.message.count({ where: { direction: 'outbound' } })).resolves.toBe(0);
  });

  it('changes status with version checks', async () => {
    const { cookie, workspace, conversationId } = await setup('owner');
    const patch = (body: object) =>
      request(app.getHttpServer())
        .patch(`${base(workspace.id)}/${conversationId}`)
        .set('Cookie', cookie)
        .set(CSRF_HEADER)
        .send(body);

    const updated: ConversationSummaryDto = (
      await patch({ status: 'closed', expectedVersion: 1 }).expect(200)
    ).body;
    expect(updated).toMatchObject({ status: 'closed', version: 2 });

    const stale = await patch({ status: 'open', expectedVersion: 1 }).expect(409);
    expect(stale.body.code).toBe(AuthErrorCode.ConversationVersionConflict);
    await patch({ status: 'archived', expectedVersion: 2 }).expect(400);
  });

  it('lets Agents work the inbox and keeps workspaces apart', async () => {
    const a = await setup('owner-a', 'account-a');
    const b = await setup('owner-b', 'account-b');
    const agent = await addMember(a.cookie, a.workspace.id, 'agent');
    const server = app.getHttpServer();

    const agentList: ConversationListDto = (
      await request(server).get(base(a.workspace.id)).set('Cookie', agent).expect(200)
    ).body;
    expect(agentList.items.map((item) => item.id)).toEqual([a.conversationId]);
    await send(agent, a.workspace.id, a.conversationId, {
      text: 'agent reply',
      clientMessageId: crypto.randomUUID(),
    }).expect(201);

    await request(server).get(base(a.workspace.id)).expect(401);
    await request(server).get(base(a.workspace.id)).set('Cookie', b.cookie).expect(403);
    const crossRead = await request(server)
      .get(`${base(b.workspace.id)}/${a.conversationId}`)
      .set('Cookie', b.cookie)
      .expect(404);
    expect(crossRead.body.code).toBe(AuthErrorCode.ConversationNotFound);
    await send(b.cookie, b.workspace.id, a.conversationId, {
      text: 'intrusion',
      clientMessageId: crypto.randomUUID(),
    }).expect(404);
    await request(server)
      .patch(`${base(b.workspace.id)}/${a.conversationId}`)
      .set('Cookie', b.cookie)
      .set(CSRF_HEADER)
      .send({ status: 'closed', expectedVersion: 1 })
      .expect(404);

    await expect(
      prisma.message.count({ where: { conversationId: a.conversationId, text: 'intrusion' } }),
    ).resolves.toBe(0);
    await expect(
      prisma.conversation.findUniqueOrThrow({ where: { id: a.conversationId } }),
    ).resolves.toMatchObject({ status: 'open' });
  });

  it('tracks unread messages per member and clears them on read or reply', async () => {
    const { cookie, workspace, target, conversationId } = await setup('owner');
    const agent = await addMember(cookie, workspace.id, 'agent');
    const server = app.getHttpServer();
    const unreadOf = async (member: string) => {
      const list: ConversationListDto = (
        await request(server).get(base(workspace.id)).set('Cookie', member).expect(200)
      ).body;
      const summary: UnreadSummaryDto = (
        await request(server)
          .get(`${base(workspace.id)}/unread`)
          .set('Cookie', member)
          .expect(200)
      ).body;
      return { count: list.items[0]?.unreadCount, conversations: summary.conversations };
    };
    const markRead = (member: string) =>
      request(server)
        .post(`${base(workspace.id)}/${conversationId}/read`)
        .set('Cookie', member)
        .set(CSRF_HEADER);

    await expect(unreadOf(cookie)).resolves.toEqual({ count: 1, conversations: 1 });
    await markRead(cookie).expect(204);
    await expect(unreadOf(cookie)).resolves.toEqual({ count: 0, conversations: 0 });
    await expect(unreadOf(agent)).resolves.toEqual({ count: 1, conversations: 1 });

    await ingestion.handle({ ...target, event: inbound('customer-1', 'in-2') });
    await ingestion.handle({ ...target, event: inbound('customer-1', 'in-3') });
    await expect(unreadOf(cookie)).resolves.toEqual({ count: 2, conversations: 1 });

    await send(cookie, workspace.id, conversationId, replyBody()).expect(201);
    await expect(unreadOf(cookie)).resolves.toEqual({ count: 0, conversations: 0 });

    await prisma.conversation.update({ where: { id: conversationId }, data: { status: 'closed' } });
    await expect(unreadOf(agent)).resolves.toMatchObject({ conversations: 0 });
  });

  it('streams an image from the channel without storing it, scoped to the workspace', async () => {
    const a = await setup('owner-a', 'account-a');
    const b = await setup('owner-b', 'account-b');
    const expired = await setup('owner-c', 'account-c', 'expired-token');
    const withImage = async (target: typeof a.target, account: string, id: string) => {
      await ingestion.handle({
        ...target,
        event: inbound('customer-1', id, {
          externalAccountId: account,
          messageType: 'attachment',
          text: null,
          attachments: [
            { kind: 'image', mimeType: 'image/png', externalId: 'media-1' },
            { kind: 'document', mimeType: 'application/pdf', externalId: 'media-2' },
          ],
        }),
      });
      return (await prisma.message.findFirstOrThrow({ where: { externalMessageId: id } })).id;
    };
    const messageId = await withImage(a.target, 'account-a', 'img-a');
    const expiredMessageId = await withImage(expired.target, 'account-c', 'img-c');
    const server = app.getHttpServer();

    const image = await request(server)
      .get(attachmentPath(a.workspace.id, a.conversationId, messageId, 0))
      .set('Cookie', a.cookie)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(image.headers['content-type']).toBe('image/png');
    expect(image.headers['cache-control']).toBe('private, max-age=300');
    expect(image.headers['x-content-type-options']).toBe('nosniff');
    expect(image.body).toEqual(Buffer.from(FAKE_MEDIA_BYTES));

    const document = await request(server)
      .get(attachmentPath(a.workspace.id, a.conversationId, messageId, 1))
      .set('Cookie', a.cookie)
      .expect(404);
    expect(document.body.code).toBe(AuthErrorCode.AttachmentNotFound);
    await request(server)
      .get(attachmentPath(a.workspace.id, a.conversationId, messageId, 7))
      .set('Cookie', a.cookie)
      .expect(404);
    await request(server)
      .get(attachmentPath(b.workspace.id, a.conversationId, messageId, 0))
      .set('Cookie', b.cookie)
      .expect(404);
    await request(server)
      .get(attachmentPath(a.workspace.id, a.conversationId, messageId, 0))
      .set('Cookie', b.cookie)
      .expect(403);

    const gone = await request(server)
      .get(attachmentPath(expired.workspace.id, expired.conversationId, expiredMessageId, 0))
      .set('Cookie', expired.cookie)
      .expect(502);
    expect(gone.body.code).toBe(AuthErrorCode.MediaUnavailable);
  });

  it('moves a resent reply to the time it was resent, after newer customer messages', async () => {
    const { cookie, workspace, target, conversationId } = await setup('owner');
    provider.queuedSendResults.push({ outcome: 'failed', retryable: false, errorCode: 'META_190' });
    const failed: MessageDto = (
      await send(cookie, workspace.id, conversationId, replyBody()).expect(201)
    ).body;
    await waitForDelivery(failed.id, 'failed');

    await ingestion.handle({
      ...target,
      event: inbound('customer-1', 'in-later', { text: 'are you there?', occurredAt: new Date() }),
    });
    await request(app.getHttpServer())
      .post(`${base(workspace.id)}/${conversationId}/messages/${failed.id}/retry`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .expect(200);
    await waitForDelivery(failed.id, 'sent');

    const detail: ConversationDetailDto = (
      await request(app.getHttpServer())
        .get(`${base(workspace.id)}/${conversationId}`)
        .set('Cookie', cookie)
        .expect(200)
    ).body;
    expect(detail.messages.map((message) => message.text).slice(-2)).toEqual([
      'are you there?',
      'hello',
    ]);
    expect(detail.conversation.lastMessage?.text).toBe('hello');
  });

  it('denies cross-tenant access to the real-time SSE inbox stream (026-inbox-realtime-sse)', async () => {
    const ownerA = await setup('sse-owner-a', 'wa-sse-a');
    const ownerB = await setup('sse-owner-b', 'wa-sse-b');

    const denied = await request(app.getHttpServer())
      .get(`${base(ownerA.workspace.id)}/events`)
      .set('Cookie', ownerB.cookie)
      .expect(403);
    expect(denied.body.code).toBe(AuthErrorCode.TenantAccessDenied);

    await request(app.getHttpServer())
      .get(`${base(ownerA.workspace.id)}/events`)
      .expect(401);
  });
});
