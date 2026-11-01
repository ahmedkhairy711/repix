import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { AuthErrorCode, ChannelProviderKind, TenantRole } from '@repix/contracts';
import type {
  CreatedWorkspaceInvitationDto,
  ConversationLeadDto,
  LeadDetailDto,
  LeadListDto,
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

const leadPath = (workspaceId: string, conversationId: string) =>
  `/api/v1/workspaces/${workspaceId}/conversations/${conversationId}/lead`;
const leadsPath = (workspaceId: string) => `/api/v1/workspaces/${workspaceId}/leads`;

describe('Leads (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let channels: ChannelsService;
  let ingestion: ConversationIngestionService;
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

  it('creates one lead per conversation, even when asked twice at once', async () => {
    const { cookie, workspace, conversationId } = await setup('owner');
    const server = app.getHttpServer();

    const before: ConversationLeadDto = (
      await request(server)
        .get(leadPath(workspace.id, conversationId))
        .set('Cookie', cookie)
        .expect(200)
    ).body;
    expect(before.lead).toBeNull();

    const [first, second] = await Promise.all(
      [1, 2].map(() =>
        request(server)
          .post(leadPath(workspace.id, conversationId))
          .set('Cookie', cookie)
          .set(CSRF_HEADER)
          .send({ interest: '  Teeth whitening  ' })
          .expect(200),
      ),
    );
    const created: LeadDetailDto = first?.body;
    expect(second?.body.lead.id).toBe(created.lead.id);
    expect(created.lead).toMatchObject({
      status: 'new',
      version: 1,
      interest: 'Teeth whitening',
      conversationId,
      contact: { externalContactId: 'customer-1' },
      channel: { provider: 'whatsapp' },
      createdByName: 'owner',
    });
    expect(created.activities.map((activity) => activity.type)).toEqual(['created']);
    await expect(prisma.lead.count()).resolves.toBe(1);
  });

  it('records status, interest, and notes, and refuses stale changes', async () => {
    const { cookie, workspace, conversationId } = await setup('owner');
    const agent = await addMember(cookie, workspace.id, 'agent');
    const server = app.getHttpServer();
    const created: LeadDetailDto = (
      await request(server)
        .post(leadPath(workspace.id, conversationId))
        .set('Cookie', cookie)
        .set(CSRF_HEADER)
        .send({})
        .expect(200)
    ).body;
    const patch = (member: string, body: object) =>
      request(server)
        .patch(`${leadsPath(workspace.id)}/${created.lead.id}`)
        .set('Cookie', member)
        .set(CSRF_HEADER)
        .send(body);

    const updated: LeadDetailDto = (
      await patch(agent, { status: 'qualified', interest: 'Braces', expectedVersion: 1 }).expect(
        200,
      )
    ).body;
    expect(updated.lead).toMatchObject({ status: 'qualified', interest: 'Braces', version: 2 });
    expect(updated.activities[0]).toMatchObject({ actorName: 'agent' });
    expect(updated.activities.map((activity) => activity.type).toSorted()).toEqual([
      'created',
      'interest_changed',
      'status_changed',
    ]);
    expect(updated.activities.find((a) => a.type === 'status_changed')).toMatchObject({
      fromStatus: 'new',
      toStatus: 'qualified',
    });

    const stale = await patch(cookie, { status: 'lost', expectedVersion: 1 }).expect(409);
    expect(stale.body.code).toBe(AuthErrorCode.LeadVersionConflict);
    await patch(cookie, { status: 'archived', expectedVersion: 2 }).expect(400);

    const noted: LeadDetailDto = (
      await request(server)
        .post(`${leadsPath(workspace.id)}/${created.lead.id}/notes`)
        .set('Cookie', cookie)
        .set(CSRF_HEADER)
        .send({ body: 'Prefers evening appointments' })
        .expect(201)
    ).body;
    expect(noted.activities[0]).toMatchObject({
      type: 'note_added',
      body: 'Prefers evening appointments',
      actorName: 'owner',
    });
    await request(server)
      .post(`${leadsPath(workspace.id)}/${created.lead.id}/notes`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ body: '   ' })
      .expect(400);

    const cleared: LeadDetailDto = (
      await patch(cookie, { interest: '  ', expectedVersion: 2 }).expect(200)
    ).body;
    expect(cleared.lead.interest).toBeNull();
  });

  it('lists leads by status, newest activity first', async () => {
    const { cookie, workspace, target, conversationId } = await setup('owner');
    await ingestion.handle({ ...target, event: inbound('customer-2', 'in-2') });
    const second = await prisma.conversation.findFirstOrThrow({
      where: { tenantId: workspace.id, id: { not: conversationId } },
    });
    const server = app.getHttpServer();
    const create = (id: string) =>
      request(server)
        .post(leadPath(workspace.id, id))
        .set('Cookie', cookie)
        .set(CSRF_HEADER)
        .send({});
    const first: LeadDetailDto = (await create(conversationId).expect(200)).body;
    await create(second.id).expect(200);
    await request(server)
      .patch(`${leadsPath(workspace.id)}/${first.lead.id}`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ status: 'won', expectedVersion: 1 })
      .expect(200);

    const all: LeadListDto = (
      await request(server).get(leadsPath(workspace.id)).set('Cookie', cookie).expect(200)
    ).body;
    expect(all.items.map((lead) => lead.conversationId)).toEqual([conversationId, second.id]);
    const won: LeadListDto = (
      await request(server)
        .get(leadsPath(workspace.id))
        .query({ status: 'won' })
        .set('Cookie', cookie)
        .expect(200)
    ).body;
    expect(won.items.map((lead) => lead.id)).toEqual([first.lead.id]);
  });

  it('keeps leads inside their workspace', async () => {
    const a = await setup('owner-a', 'account-a');
    const b = await setup('owner-b', 'account-b');
    const server = app.getHttpServer();
    const lead: LeadDetailDto = (
      await request(server)
        .post(leadPath(a.workspace.id, a.conversationId))
        .set('Cookie', a.cookie)
        .set(CSRF_HEADER)
        .send({})
        .expect(200)
    ).body;

    await request(server).get(leadsPath(a.workspace.id)).expect(401);
    await request(server).get(leadsPath(a.workspace.id)).set('Cookie', b.cookie).expect(403);
    const crossCreate = await request(server)
      .post(leadPath(b.workspace.id, a.conversationId))
      .set('Cookie', b.cookie)
      .set(CSRF_HEADER)
      .send({})
      .expect(404);
    expect(crossCreate.body.code).toBe(AuthErrorCode.ConversationNotFound);
    const crossRead = await request(server)
      .get(`${leadsPath(b.workspace.id)}/${lead.lead.id}`)
      .set('Cookie', b.cookie)
      .expect(404);
    expect(crossRead.body.code).toBe(AuthErrorCode.LeadNotFound);
    await request(server)
      .patch(`${leadsPath(b.workspace.id)}/${lead.lead.id}`)
      .set('Cookie', b.cookie)
      .set(CSRF_HEADER)
      .send({ status: 'lost', expectedVersion: 1 })
      .expect(404);
    await request(server)
      .post(`${leadsPath(b.workspace.id)}/${lead.lead.id}/notes`)
      .set('Cookie', b.cookie)
      .set(CSRF_HEADER)
      .send({ body: 'intrusion' })
      .expect(404);
    const own: LeadListDto = (
      await request(server).get(leadsPath(b.workspace.id)).set('Cookie', b.cookie).expect(200)
    ).body;
    expect(own.items).toEqual([]);
    await expect(prisma.leadActivity.count({ where: { body: 'intrusion' } })).resolves.toBe(0);
  });
});
