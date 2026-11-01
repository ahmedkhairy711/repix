import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { AuthErrorCode, ChannelProviderKind, ChannelStatus, TenantRole } from '@repix/contracts';
import type {
  ChannelListDto,
  CreatedWorkspaceInvitationDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { SecretBoxError } from '../src/common/crypto/secret-box.js';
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
import { FakeChannelProvider } from './support/fake-channel-provider.js';

const CSRF_HEADER = { 'X-Repix-Client': 'web' } as const;
const SECRET_TOKEN = 'plaintext-test-access-token';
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

const connectInput = (externalAccountId = 'account-1', accessToken = SECRET_TOKEN) => ({
  provider: ChannelProviderKind.WhatsApp,
  externalAccountId,
  displayName: 'Noor Clinic',
  credentials: { accessToken },
});

describe('Channels (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let channels: ChannelsService;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();
  const fakeProvider = new FakeChannelProvider(ChannelProviderKind.WhatsApp);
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

  function listChannels(cookie: string, workspaceId: string) {
    return request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceId}/channels`)
      .set('Cookie', cookie);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GOOGLE_OAUTH_CLIENT)
      .useValue(fakeGoogle)
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .overrideProvider(CHANNEL_PROVIDERS)
      .useValue([fakeProvider])
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app, ['http://localhost:5173']);
    await app.init();

    prisma = app.get(PrismaService);
    channels = app.get(ChannelsService);
  });

  beforeEach(async () => {
    throttlerStorage.reset();
    fakeProvider.statusCheckError = null;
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

  it('stores only ciphertext and decrypts for the owning workspace', async () => {
    const { workspace } = await createOwner('owner');
    const channel = await channels.connect(workspace.id, connectInput(), ACTOR);

    const stored = await prisma.channelCredential.findFirstOrThrow({
      where: { channelId: channel.id },
    });
    expect(stored.ciphertext).not.toContain(SECRET_TOKEN);
    await expect(channels.getCredentials(workspace.id, channel.id)).resolves.toEqual({
      accessToken: SECRET_TOKEN,
    });
  });

  it('refuses ciphertext copied onto another channel', async () => {
    const { workspace } = await createOwner('owner');
    const first = await channels.connect(workspace.id, connectInput('account-1'), ACTOR);
    const second = await channels.connect(workspace.id, connectInput('account-2', 'other'), ACTOR);

    const source = await prisma.channelCredential.findFirstOrThrow({
      where: { channelId: first.id },
    });
    await prisma.channelCredential.update({
      where: { channelId: second.id },
      data: { ciphertext: source.ciphertext },
    });

    await expect(channels.getCredentials(workspace.id, second.id)).rejects.toThrow(SecretBoxError);
  });

  it('keeps another workspace away from channels and credentials', async () => {
    const a = await createOwner('owner-a');
    const b = await createOwner('owner-b');
    const channel = await channels.connect(a.workspace.id, connectInput(), ACTOR);

    await listChannels(b.cookie, a.workspace.id).expect(403);
    const own: ChannelListDto = (await listChannels(b.cookie, b.workspace.id).expect(200)).body;
    expect(own.items).toEqual([]);

    await expect(channels.getCredentials(b.workspace.id, channel.id)).rejects.toMatchObject({
      response: { code: AuthErrorCode.ChannelNotFound },
    });
    await expect(channels.refreshStatus(b.workspace.id, channel.id)).rejects.toMatchObject({
      response: { code: AuthErrorCode.ChannelNotFound },
    });
    await expect(channels.disconnect(b.workspace.id, channel.id, ACTOR)).rejects.toMatchObject({
      response: { code: AuthErrorCode.ChannelNotFound },
    });
    await expect(channels.getCredentials(a.workspace.id, channel.id)).resolves.toEqual({
      accessToken: SECRET_TOKEN,
    });
  });

  it('rejects an account already connected to another workspace', async () => {
    const a = await createOwner('owner-a');
    const b = await createOwner('owner-b');
    const channel = await channels.connect(a.workspace.id, connectInput(), ACTOR);

    await expect(
      channels.connect(b.workspace.id, connectInput('account-1', 'attacker'), ACTOR),
    ).rejects.toMatchObject({
      response: { code: AuthErrorCode.ChannelAccountAlreadyLinked },
    });

    await expect(channels.getCredentials(a.workspace.id, channel.id)).resolves.toEqual({
      accessToken: SECRET_TOKEN,
    });
  });

  it('admits one workspace when two connect the same account concurrently', async () => {
    const a = await createOwner('owner-a');
    const b = await createOwner('owner-b');

    const results = await Promise.allSettled([
      channels.connect(a.workspace.id, connectInput(), ACTOR),
      channels.connect(b.workspace.id, connectInput(), ACTOR),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    await expect(prisma.channel.count()).resolves.toBe(1);
  });

  it('reconnects in place and replaces credentials', async () => {
    const { workspace } = await createOwner('owner');
    const first = await channels.connect(workspace.id, connectInput(), ACTOR);
    const second = await channels.connect(workspace.id, connectInput('account-1', 'new'), ACTOR);

    expect(second.id).toBe(first.id);
    await expect(channels.getCredentials(workspace.id, first.id)).resolves.toEqual({
      accessToken: 'new',
    });
  });

  it('deletes credentials on disconnect and audits both actions without secrets', async () => {
    const { workspace } = await createOwner('owner');
    const channel = await channels.connect(workspace.id, connectInput(), ACTOR);
    const disconnected = await channels.disconnect(workspace.id, channel.id, ACTOR);

    expect(disconnected.status).toBe(ChannelStatus.Disconnected);
    await expect(prisma.channelCredential.count()).resolves.toBe(0);
    await expect(channels.getCredentials(workspace.id, channel.id)).rejects.toMatchObject({
      response: { code: AuthErrorCode.ChannelNotFound },
    });

    const logs = await prisma.auditLog.findMany({
      where: { action: { in: [AuditAction.ChannelConnected, AuditAction.ChannelDisconnected] } },
    });
    expect(logs).toHaveLength(2);
    expect(JSON.stringify(logs)).not.toContain(SECRET_TOKEN);
  });

  it('records provider health, including outages and unreadable credentials', async () => {
    const { workspace } = await createOwner('owner');
    const channel = await channels.connect(
      workspace.id,
      connectInput('account-1', 'expired-token'),
      ACTOR,
    );

    await expect(channels.refreshStatus(workspace.id, channel.id)).resolves.toMatchObject({
      status: ChannelStatus.NeedsAttention,
      statusErrorCode: 'E_TOKEN_EXPIRED',
      lastCheckedAt: expect.any(String),
    });

    await channels.connect(workspace.id, connectInput('account-1', 'valid'), ACTOR);
    await expect(channels.refreshStatus(workspace.id, channel.id)).resolves.toMatchObject({
      status: ChannelStatus.Connected,
      statusErrorCode: null,
    });

    fakeProvider.statusCheckError = new Error('provider down');
    await expect(channels.refreshStatus(workspace.id, channel.id)).resolves.toMatchObject({
      status: ChannelStatus.NeedsAttention,
      statusErrorCode: 'STATUS_CHECK_FAILED',
    });

    fakeProvider.statusCheckError = null;
    await prisma.channelCredential.update({
      where: { channelId: channel.id },
      data: { ciphertext: 'corrupted' },
    });
    await expect(channels.refreshStatus(workspace.id, channel.id)).resolves.toMatchObject({
      status: ChannelStatus.NeedsAttention,
      statusErrorCode: 'STATUS_CHECK_FAILED',
    });
  });

  it('leaves a disconnected channel disconnected when status is refreshed', async () => {
    const { workspace } = await createOwner('owner');
    const channel = await channels.connect(workspace.id, connectInput(), ACTOR);
    await channels.disconnect(workspace.id, channel.id, ACTOR);

    await expect(channels.refreshStatus(workspace.id, channel.id)).resolves.toMatchObject({
      status: ChannelStatus.Disconnected,
      statusErrorCode: null,
      lastCheckedAt: null,
    });
  });

  it('refuses a provider kind with no implementation', async () => {
    const { workspace } = await createOwner('owner');

    await expect(
      channels.connect(
        workspace.id,
        { ...connectInput(), provider: ChannelProviderKind.Messenger },
        ACTOR,
      ),
    ).rejects.toThrow('No channel provider');
    await expect(prisma.channel.count()).resolves.toBe(0);
  });

  it('lets every role list channels, without credentials, and rejects signed-out users', async () => {
    const { cookie, workspace } = await createOwner('owner');
    await channels.connect(workspace.id, connectInput(), ACTOR);
    const admin = await addMember(cookie, workspace.id, 'admin', TenantRole.Admin);
    const agent = await addMember(cookie, workspace.id, 'agent', TenantRole.Agent);

    const responses = await Promise.all(
      [cookie, admin, agent].map((memberCookie) =>
        listChannels(memberCookie, workspace.id).expect(200),
      ),
    );
    for (const res of responses) {
      const body: ChannelListDto = res.body;
      expect(body.items).toHaveLength(1);
      expect(body.items[0]).toMatchObject({
        workspaceId: workspace.id,
        provider: ChannelProviderKind.WhatsApp,
        status: ChannelStatus.Connected,
      });
      expect(JSON.stringify(res.body)).not.toContain(SECRET_TOKEN);
      expect(JSON.stringify(res.body)).not.toContain('ciphertext');
    }

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspace.id}/channels`)
      .expect(401);
  });
});
