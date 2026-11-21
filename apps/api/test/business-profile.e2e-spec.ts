import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { AuthErrorCode, BusinessFieldError, TenantRole } from '@repix/contracts';
import type {
  BusinessProfileDto,
  CreatedWorkspaceInvitationDto,
  DayHours,
  OnboardingStatusDto,
  SessionStateDto,
  Weekday,
  WeeklyHours,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { LogOutboxMailSender } from '../src/common/mail/log-outbox-mail.sender.js';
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
  private readonly codeMap = new Map<string, GoogleVerifiedIdentity>();

  isConfigured(): boolean {
    return true;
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
    const found = this.codeMap.get(params.code);
    if (!found) {
      return Promise.reject(new Error('Invalid authorization code'));
    }
    return Promise.resolve(found);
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

const namedIdentity = (name: string): GoogleVerifiedIdentity => ({
  providerAccountId: `sub-${name}`,
  email: `${name}@example.eg`,
  emailVerified: true,
  fullName: name,
  avatarUrl: null,
});

function closedWeek(overrides: Partial<Record<Weekday, DayHours>> = {}): WeeklyHours {
  const closed: DayHours = { mode: 'closed' };
  return {
    sun: closed,
    mon: closed,
    tue: closed,
    wed: closed,
    thu: closed,
    fri: closed,
    sat: closed,
    ...overrides,
  };
}

const validProfile = (expectedVersion: number) => ({
  expectedVersion,
  displayName: 'Noor Clinic Downtown',
  category: 'clinic_medical',
  defaultLanguage: 'ar',
  timezone: 'Africa/Cairo',
  description: 'Family clinic',
  publicPhone: '٠١٠١٢٣٤٥٦٧٨',
  businessEmail: 'Hello@NoorClinic.eg',
  website: 'https://noorclinic.eg',
  governorateCity: 'Menoufia',
  mapLink: 'https://maps.example.com/noor',
});

const api = (path: string) => `/api/v1/workspaces/${path}`;

describe('Business Profile, Working Hours & Onboarding (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let mailOutbox: LogOutboxMailSender;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();
  let authSeq = 0;

  async function signInWithGoogle(
    identity: GoogleVerifiedIdentity,
    options?: { lang?: 'ar' | 'en'; returnTo?: string },
  ): Promise<{ sessionCookie: string; redirectLocation: string }> {
    const lang = options?.lang ?? 'en';
    const startPath = options?.returnTo
      ? `/api/v1/auth/google/start?lang=${lang}&returnTo=${encodeURIComponent(options.returnTo)}`
      : `/api/v1/auth/google/start?lang=${lang}`;

    const startRes = await request(app.getHttpServer()).get(startPath).expect(302);
    const stateCookie = extractNamedCookie(startRes.headers['set-cookie'], 'repix_oauth_state');
    const googleRedirect = new URL(String(startRes.headers.location));
    const state = googleRedirect.searchParams.get('state') ?? '';

    authSeq += 1;
    const authCode = `code-${identity.providerAccountId}-${String(authSeq)}`;
    fakeGoogle.registerCode(authCode, identity);

    const callbackRes = await request(app.getHttpServer())
      .get(
        `/api/v1/auth/google/callback?code=${encodeURIComponent(authCode)}&state=${encodeURIComponent(state)}`,
      )
      .set('Cookie', stateCookie)
      .expect(302);

    const sessionCookie = extractNamedCookie(callbackRes.headers['set-cookie'], 'repix_session');
    return {
      sessionCookie,
      redirectLocation: String(callbackRes.headers.location),
    };
  }

  async function createOwnerWorkspace(
    identity: GoogleVerifiedIdentity,
    workspaceName: string,
  ): Promise<{ sessionCookie: string; workspace: WorkspaceSummaryDto }> {
    const { sessionCookie } = await signInWithGoogle(identity);
    const res = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', sessionCookie)
      .set(CSRF_HEADER)
      .send({
        name: workspaceName,
        defaultLanguage: 'en',
        timezone: 'Africa/Cairo',
      })
      .expect(201);

    const workspace: WorkspaceSummaryDto = res.body;
    return { sessionCookie, workspace };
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
    configureApp(app, ['http://localhost:5173']);
    await app.init();

    prisma = app.get(PrismaService);
    mailOutbox = app.get(LogOutboxMailSender);
  });

  beforeEach(async () => {
    fakeGoogle.reset();
    throttlerStorage.reset();
    mailOutbox.clearOutbox();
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

  function getProfile(cookie: string, workspaceId: string) {
    return request(app.getHttpServer())
      .get(api(`${workspaceId}/business-profile`))
      .set('Cookie', cookie);
  }

  function putProfile(cookie: string, workspaceId: string, body: object) {
    return request(app.getHttpServer())
      .put(api(`${workspaceId}/business-profile`))
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send(body);
  }

  function putHours(cookie: string, workspaceId: string, body: object) {
    return request(app.getHttpServer())
      .put(api(`${workspaceId}/business-profile/hours`))
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send(body);
  }

  async function addMember(
    ownerCookie: string,
    workspaceId: string,
    name: string,
    role: TenantRole,
  ): Promise<string> {
    const invite = await request(app.getHttpServer())
      .post(api(`${workspaceId}/invitations`))
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({ email: `${name}@example.eg`, role })
      .expect(201);
    const created: CreatedWorkspaceInvitationDto = invite.body;
    const token = new URL(created.inviteUrl).searchParams.get('token') ?? '';
    const { sessionCookie } = await signInWithGoogle(namedIdentity(name));
    const accepted = await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', sessionCookie)
      .set(CSRF_HEADER)
      .send({ token })
      .expect(200);
    const state: SessionStateDto = accepted.body;
    expect(state.activeWorkspace?.id).toBe(workspaceId);
    return sessionCookie;
  }

  it('creates a pre-filled profile with each workspace and saves normalized values', async () => {
    const { sessionCookie, workspace } = await createOwnerWorkspace(namedIdentity('owner'), 'Noor');

    const initial: BusinessProfileDto = (await getProfile(sessionCookie, workspace.id).expect(200))
      .body;
    expect(initial).toMatchObject({
      displayName: 'Noor',
      timezone: 'Africa/Cairo',
      category: null,
      workingHours: null,
      version: 1,
      isComplete: false,
    });

    const saved: BusinessProfileDto = (
      await putProfile(sessionCookie, workspace.id, validProfile(1)).expect(200)
    ).body;
    expect(saved).toMatchObject({
      displayName: 'Noor Clinic Downtown',
      publicPhone: '+201012345678',
      businessEmail: 'hello@noorclinic.eg',
      defaultLanguage: 'ar',
      version: 2,
      isComplete: true,
      lastUpdatedByName: 'owner',
    });

    const reloaded: WorkspaceSummaryDto = (
      await request(app.getHttpServer())
        .get(api(workspace.id))
        .set('Cookie', sessionCookie)
        .expect(200)
    ).body;
    expect(reloaded.name).toBe('Noor Clinic Downtown');
    expect(reloaded.slug).toBe(workspace.slug);
  });

  it('audits changed field names without their values', async () => {
    const { sessionCookie, workspace } = await createOwnerWorkspace(namedIdentity('owner'), 'Noor');
    await putProfile(sessionCookie, workspace.id, validProfile(1)).expect(200);

    const log = await prisma.auditLog.findFirstOrThrow({
      where: { action: AuditAction.BusinessProfileUpdated, tenantId: workspace.id },
    });
    expect(JSON.stringify(log.metadata)).toContain('publicPhone');
    expect(JSON.stringify(log.metadata)).not.toContain('+20');
    expect(JSON.stringify(log.metadata)).not.toContain('noorclinic');
  });

  it('lets an Admin edit, and gives an Agent read-only access with audited denials', async () => {
    const { sessionCookie: owner, workspace } = await createOwnerWorkspace(
      namedIdentity('owner'),
      'Noor',
    );
    const admin = await addMember(owner, workspace.id, 'admin', TenantRole.Admin);
    const agent = await addMember(owner, workspace.id, 'agent', TenantRole.Agent);

    await putProfile(admin, workspace.id, validProfile(1)).expect(200);

    const read: BusinessProfileDto = (await getProfile(agent, workspace.id).expect(200)).body;
    expect(read.displayName).toBe('Noor Clinic Downtown');

    const denied = await putProfile(agent, workspace.id, validProfile(2)).expect(403);
    expect(denied.body.code).toBe(AuthErrorCode.InsufficientRole);
    await putHours(agent, workspace.id, {
      expectedHoursVersion: 1,
      hours: closedWeek(),
    }).expect(403);

    const denials = await prisma.auditLog.count({
      where: { action: AuditAction.WorkspaceRoleDenied, outcome: 'denied', tenantId: workspace.id },
    });
    expect(denials).toBe(2);
    const unchanged: BusinessProfileDto = (await getProfile(agent, workspace.id).expect(200)).body;
    expect(unchanged.version).toBe(2);
    expect(unchanged.workingHours).toBeNull();
  });

  it('denies every cross-tenant read and write without disclosing data', async () => {
    const { sessionCookie: ownerA, workspace: workspaceA } = await createOwnerWorkspace(
      namedIdentity('owner-a'),
      'Secret Clinic A',
    );
    const { sessionCookie: ownerB } = await createOwnerWorkspace(namedIdentity('owner-b'), 'Bravo');
    await putProfile(ownerA, workspaceA.id, validProfile(1)).expect(200);

    const read = await getProfile(ownerB, workspaceA.id).expect(403);
    expect(read.body.code).toBe(AuthErrorCode.TenantAccessDenied);
    expect(JSON.stringify(read.body)).not.toContain('Noor');

    await putProfile(ownerB, workspaceA.id, validProfile(2)).expect(403);
    await putHours(ownerB, workspaceA.id, {
      expectedHoursVersion: 1,
      hours: closedWeek(),
    }).expect(403);
    await request(app.getHttpServer())
      .get(api(`${workspaceA.id}/onboarding-status`))
      .set('Cookie', ownerB)
      .expect(403);
    await request(app.getHttpServer())
      .get(api(`${workspaceA.id}/overview-analytics`))
      .set('Cookie', ownerB)
      .expect(403);

    const unchanged: BusinessProfileDto = (await getProfile(ownerA, workspaceA.id).expect(200))
      .body;
    expect(unchanged.version).toBe(2);
    expect(unchanged.workingHours).toBeNull();
  });

  it('requires authentication and the CSRF header', async () => {
    const { sessionCookie, workspace } = await createOwnerWorkspace(namedIdentity('owner'), 'Noor');

    const anonymous = await request(app.getHttpServer()).get(
      api(`${workspace.id}/business-profile`),
    );
    expect(anonymous.status).toBe(401);

    const noCsrf = await request(app.getHttpServer())
      .put(api(`${workspace.id}/business-profile`))
      .set('Cookie', sessionCookie)
      .send(validProfile(1));
    expect(noCsrf.status).toBe(403);
  });

  it('rejects a stale save without overwriting, for profile and hours independently', async () => {
    const { sessionCookie, workspace } = await createOwnerWorkspace(namedIdentity('owner'), 'Noor');
    await putProfile(sessionCookie, workspace.id, validProfile(1)).expect(200);

    const stale = await putProfile(sessionCookie, workspace.id, {
      ...validProfile(1),
      displayName: 'Overwrite',
    }).expect(409);
    expect(stale.body.code).toBe(AuthErrorCode.BusinessProfileVersionConflict);

    // A profile save must not invalidate an open hours form.
    await putHours(sessionCookie, workspace.id, {
      expectedHoursVersion: 1,
      hours: closedWeek(),
    }).expect(200);
    await putHours(sessionCookie, workspace.id, {
      expectedHoursVersion: 1,
      hours: closedWeek(),
    }).expect(409);

    const current: BusinessProfileDto = (await getProfile(sessionCookie, workspace.id).expect(200))
      .body;
    expect(current.displayName).toBe('Noor Clinic Downtown');
    expect(current.hoursVersion).toBe(2);
  });

  it('returns field error codes and saves nothing on invalid input', async () => {
    const { sessionCookie, workspace } = await createOwnerWorkspace(namedIdentity('owner'), 'Noor');
    const res = await putProfile(sessionCookie, workspace.id, {
      ...validProfile(1),
      displayName: 'N',
      category: 'other',
      publicPhone: 'not-a-phone',
      businessEmail: 'nope',
      website: 'ftp://noor.eg',
      mapLink: 'http://maps.example.com',
      description: 'x'.repeat(501),
      timezone: 'Mars/Base',
    }).expect(400);

    expect(res.body.code).toBe(AuthErrorCode.ValidationError);
    expect(res.body.details).toMatchObject({
      displayName: expect.arrayContaining([BusinessFieldError.DisplayNameLength]),
      categoryCustomLabel: expect.arrayContaining([BusinessFieldError.CustomLabelRequired]),
      publicPhone: expect.arrayContaining([BusinessFieldError.InvalidPhone]),
      businessEmail: expect.arrayContaining([BusinessFieldError.InvalidEmail]),
      website: expect.arrayContaining([BusinessFieldError.InvalidWebsite]),
      mapLink: expect.arrayContaining([BusinessFieldError.InvalidMapLink]),
      description: expect.arrayContaining([BusinessFieldError.TextTooLong]),
      timezone: expect.arrayContaining([BusinessFieldError.InvalidTimezone]),
    });

    const current: BusinessProfileDto = (await getProfile(sessionCookie, workspace.id).expect(200))
      .body;
    expect(current.version).toBe(1);
    expect(current.displayName).toBe('Noor');
  });

  it('stores valid hours and reports per-day errors for invalid ones', async () => {
    const { sessionCookie, workspace } = await createOwnerWorkspace(namedIdentity('owner'), 'Noor');

    const overlap = await putHours(sessionCookie, workspace.id, {
      expectedHoursVersion: 1,
      hours: closedWeek({
        sun: {
          mode: 'ranges',
          ranges: [
            { open: '10:00', close: '15:00' },
            { open: '14:00', close: '18:00' },
          ],
        },
      }),
    }).expect(400);
    expect(overlap.body.details).toEqual({ 'hours.sun': [BusinessFieldError.RangeOverlap] });

    const hours = closedWeek({
      sun: {
        mode: 'ranges',
        ranges: [
          { open: '10:00', close: '14:00' },
          { open: '18:00', close: '22:00' },
        ],
      },
      mon: { mode: 'open24' },
      sat: { mode: 'ranges', ranges: [{ open: '16:00', close: '02:00' }] },
    });
    const saved: BusinessProfileDto = (
      await putHours(sessionCookie, workspace.id, { expectedHoursVersion: 1, hours }).expect(200)
    ).body;
    expect(saved.workingHours).toEqual(hours);
  });

  it('derives onboarding status from workspace data, with coming-soon steps excluded', async () => {
    const { sessionCookie, workspace } = await createOwnerWorkspace(namedIdentity('owner'), 'Noor');
    const status = async (): Promise<OnboardingStatusDto> =>
      (
        await request(app.getHttpServer())
          .get(api(`${workspace.id}/onboarding-status`))
          .set('Cookie', sessionCookie)
          .expect(200)
      ).body;

    expect(await status()).toMatchObject({
      doneCount: 0,
      availableCount: 5,
      steps: [
        { key: 'profile', status: 'todo' },
        { key: 'hours', status: 'todo' },
        { key: 'team', status: 'todo' },
        { key: 'channels', status: 'todo' },
        { key: 'knowledge', status: 'todo' },
      ],
    });

    await putProfile(sessionCookie, workspace.id, validProfile(1)).expect(200);
    // Every day closed still counts: hours were deliberately set.
    await putHours(sessionCookie, workspace.id, {
      expectedHoursVersion: 1,
      hours: closedWeek(),
    }).expect(200);
    await request(app.getHttpServer())
      .post(api(`${workspace.id}/invitations`))
      .set('Cookie', sessionCookie)
      .set(CSRF_HEADER)
      .send({ email: 'sara@example.eg', role: TenantRole.Agent })
      .expect(201);

    expect(await status()).toMatchObject({ doneCount: 3, availableCount: 5 });

    await request(app.getHttpServer())
      .post(api(`${workspace.id}/knowledge`))
      .set('Cookie', sessionCookie)
      .set(CSRF_HEADER)
      .send({
        type: 'faq',
        approve: true,
        content: { question: 'Do you deliver?', answer: 'Yes, within Menoufia.' },
      })
      .expect(201);
    expect(await status()).toMatchObject({ doneCount: 4, availableCount: 5 });

    await prisma.channel.create({
      data: {
        tenantId: workspace.id,
        provider: 'whatsapp',
        externalAccountId: 'wa-onboard-1',
        displayName: 'Clinic WhatsApp',
        status: 'connected',
        connectedAt: new Date(),
      },
    });
    expect(await status()).toMatchObject({ doneCount: 5, availableCount: 5 });
  });

  it('returns live tenant-isolated overview analytics across conversations, leads, channels, knowledge, and copilot', async () => {
    const { sessionCookie: ownerA, workspace: workspaceA } = await createOwnerWorkspace(
      namedIdentity('analytics-a'),
      'Analytics Clinic A',
    );
    const { workspace: workspaceB } = await createOwnerWorkspace(
      namedIdentity('analytics-b'),
      'Other Clinic B',
    );

    const waChannel = await prisma.channel.create({
      data: {
        tenantId: workspaceA.id,
        provider: 'whatsapp',
        externalAccountId: 'wa-an-1',
        displayName: 'WhatsApp Main',
        status: 'connected',
        connectedAt: new Date(),
      },
    });
    await prisma.channel.create({
      data: {
        tenantId: workspaceA.id,
        provider: 'messenger',
        externalAccountId: 'fb-an-1',
        displayName: 'FB Page',
        status: 'needs_attention',
        connectedAt: new Date(),
      },
    });
    // Noise in workspace B MUST never leak into workspace A counts
    await prisma.channel.create({
      data: {
        tenantId: workspaceB.id,
        provider: 'whatsapp',
        externalAccountId: 'wa-noise-b',
        displayName: 'Noise WA',
        status: 'connected',
        connectedAt: new Date(),
      },
    });

    const contact = await prisma.contact.create({
      data: {
        tenantId: workspaceA.id,
        channelId: waChannel.id,
        externalContactId: '201001112222',
        displayName: 'Omar',
      },
    });
    const convOpen = await prisma.conversation.create({
      data: {
        tenantId: workspaceA.id,
        channelId: waChannel.id,
        contactId: contact.id,
        externalConversationId: 'conv-an-1',
        status: 'open',
        lastMessageAt: new Date(),
        lastInboundAt: new Date(),
      },
    });
    await prisma.message.createMany({
      data: [
        {
          tenantId: workspaceA.id,
          channelId: waChannel.id,
          conversationId: convOpen.id,
          direction: 'inbound',
          source: 'customer',
          type: 'text',
          text: 'Hello',
          occurredAt: new Date(),
        },
        {
          tenantId: workspaceA.id,
          channelId: waChannel.id,
          conversationId: convOpen.id,
          direction: 'outbound',
          source: 'ai',
          type: 'text',
          text: 'Hi from AI',
          occurredAt: new Date(),
        },
        {
          tenantId: workspaceA.id,
          channelId: waChannel.id,
          conversationId: convOpen.id,
          direction: 'outbound',
          source: 'agent',
          type: 'text',
          text: 'Hi from agent',
          occurredAt: new Date(),
        },
      ],
    });
    await prisma.lead.create({
      data: {
        tenantId: workspaceA.id,
        channelId: waChannel.id,
        contactId: contact.id,
        conversationId: convOpen.id,
        status: 'qualified',
        interest: 'Dental consultation',
      },
    });
    await prisma.knowledgeEntry.create({
      data: {
        tenantId: workspaceA.id,
        type: 'faq',
        state: 'approved',
        content: { question: 'Hours?', answer: '9-5' },
        searchText: 'hours 9 5',
      },
    });

    const res = await request(app.getHttpServer())
      .get(api(`${workspaceA.id}/overview-analytics?days=7`))
      .set('Cookie', ownerA)
      .expect(200);

    expect(res.body).toMatchObject({
      windowDays: 7,
      conversations: {
        openCount: 1,
        pendingCount: 0,
        closedCount: 0,
        unreadConversationsCount: 1,
        inboundMessagesWindow: 1,
        aiRepliesWindow: 1,
        agentRepliesWindow: 1,
        aiPausedCount: 0,
      },
      leads: {
        totalCount: 1,
        newInWindowCount: 1,
        qualifiedCount: 1,
        wonCount: 0,
      },
      channels: {
        connectedCount: 2,
        whatsappCount: 1,
        messengerCount: 1,
        errorCount: 1,
      },
      knowledge: {
        approvedCount: 1,
        draftCount: 0,
      },
      copilot: {
        connectedSystemsCount: 0,
        enabledActionsCount: 0,
        executionsWindow: 0,
        completedExecutionsWindow: 0,
        pendingApprovalsCount: 0,
      },
    });
  });
});
