import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { AuthErrorCode, KnowledgeFieldError, TenantRole } from '@repix/contracts';
import type {
  CreatedWorkspaceInvitationDto,
  KnowledgeEntryDto,
  KnowledgeListDto,
  KnowledgePreviewDto,
  OnboardingStatusDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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
import { addDays, todayIn } from '../src/modules/knowledge/closure-status.js';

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

const identityFor = (name: string): GoogleVerifiedIdentity => ({
  providerAccountId: `sub-${name}`,
  email: `${name}@example.eg`,
  emailVerified: true,
  fullName: name,
  avatarUrl: null,
});

const SERVICE = {
  name: 'تنظيف بشرة',
  description: 'تنظيف عميق للوجه',
  group: 'الوجه',
  durationMinutes: 60,
  price: { kind: 'fixed', amountMinor: 85000 },
};

const FAQ = { question: 'هل يوجد توصيل لأشمون؟', answer: 'نعم، التوصيل لأشمون خلال يوم.' };
const POLICY = {
  kind: 'cancellation',
  title: 'سياسة الإلغاء',
  body: 'يمكن الإلغاء قبل الموعد بأربع وعشرين ساعة.',
};
const BRANCH = {
  name: 'فرع شبين',
  area: 'شبين الكوم',
  streetAddress: null,
  mapLink: null,
  phone: null,
  workingHours: null,
};

const base = (workspaceId: string) => `/api/v1/workspaces/${workspaceId}/knowledge`;

const closure = (branchId: string | null, startsOn: string, endsOn: string) => ({
  type: 'closure',
  approve: true,
  content: { title: 'إجازة العيد', startsOn, endsOn, branchId },
});

const fixtureService = (name: string, description: string) => ({
  type: 'service',
  content: {
    name,
    description,
    group: null,
    durationMinutes: null,
    price: { kind: 'from', amountMinor: 30000 },
  },
});

describe('Knowledge (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();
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

  async function setup(name: string): Promise<{ cookie: string; workspace: WorkspaceSummaryDto }> {
    const cookie = await signIn(name);
    const res = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ name: `${name} workspace`, defaultLanguage: 'ar', timezone: 'Africa/Cairo' })
      .expect(201);
    return { cookie, workspace: res.body };
  }

  async function addAgent(ownerCookie: string, workspaceId: string, name: string) {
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

  function create(cookie: string, workspaceId: string, body: object) {
    return request(app.getHttpServer())
      .post(base(workspaceId))
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send(body);
  }

  function action(
    cookie: string,
    workspaceId: string,
    entryId: string,
    name: string,
    version: number,
  ) {
    return request(app.getHttpServer())
      .post(`${base(workspaceId)}/${entryId}/${name}`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ expectedVersion: version });
  }

  function edit(
    cookie: string,
    workspaceId: string,
    entryId: string,
    content: object,
    version: number,
  ) {
    return request(app.getHttpServer())
      .patch(`${base(workspaceId)}/${entryId}`)
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ content, expectedVersion: version });
  }

  async function list(cookie: string, workspaceId: string, query = ''): Promise<KnowledgeListDto> {
    return (
      await request(app.getHttpServer())
        .get(`${base(workspaceId)}${query}`)
        .set('Cookie', cookie)
        .expect(200)
    ).body;
  }

  async function preview(
    cookie: string,
    workspaceId: string,
    question: string,
  ): Promise<KnowledgePreviewDto> {
    return (
      await request(app.getHttpServer())
        .post(`${base(workspaceId)}/preview`)
        .set('Cookie', cookie)
        .set(CSRF_HEADER)
        .send({ question })
        .expect(200)
    ).body;
  }

  async function onboardingKnowledge(
    cookie: string,
    workspaceId: string,
  ): Promise<string | undefined> {
    const status: OnboardingStatusDto = (
      await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${workspaceId}/onboarding-status`)
        .set('Cookie', cookie)
        .expect(200)
    ).body;
    return status.steps.find((step) => step.key === 'knowledge')?.status;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GOOGLE_OAUTH_CLIENT)
      .useValue(fakeGoogle)
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app, ['http://localhost:5173']);
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    throttlerStorage.reset();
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

  describe('services and approval (US1)', () => {
    it('keeps drafts out of use until approved, then records who approved', async () => {
      const { cookie, workspace } = await setup('owner');
      const agent = await addAgent(cookie, workspace.id, 'agent');

      const draft: KnowledgeEntryDto = (
        await create(cookie, workspace.id, { type: 'service', content: SERVICE }).expect(201)
      ).body;
      expect(draft).toMatchObject({
        type: 'service',
        state: 'draft',
        version: 1,
        createdByName: 'owner',
      });
      expect((await preview(cookie, workspace.id, 'بكام تنظيف البشره؟')).matches).toEqual([]);
      expect((await list(agent, workspace.id)).items).toEqual([]);
      await request(app.getHttpServer())
        .get(`${base(workspace.id)}/${draft.id}`)
        .set('Cookie', agent)
        .expect(404);
      expect(await onboardingKnowledge(cookie, workspace.id)).toBe('todo');

      const approved: KnowledgeEntryDto = (
        await action(cookie, workspace.id, draft.id, 'approve', 1).expect(200)
      ).body;
      expect(approved).toMatchObject({ state: 'approved', version: 2, approvedByName: 'owner' });

      const found = await preview(agent, workspace.id, 'بكام تنظيف البشره؟');
      expect(found.matches.map((match) => match.entry.id)).toEqual([draft.id]);
      expect(found.matches[0]?.matchedTerms).toEqual(expect.arrayContaining(['تنظيف', 'بشره']));
      expect((await list(agent, workspace.id)).items.map((item) => item.id)).toEqual([draft.id]);
      expect(await onboardingKnowledge(cookie, workspace.id)).toBe('done');

      const audit = await prisma.auditLog.findMany({
        where: { action: 'knowledge_entry.approved' },
      });
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({ targetId: draft.id, metadata: { type: 'service' } });
    });

    it('keeps the approved price in use while an edit waits, then approves or discards it', async () => {
      const { cookie, workspace } = await setup('owner');
      const agent = await addAgent(cookie, workspace.id, 'agent');
      const entry: KnowledgeEntryDto = (
        await create(cookie, workspace.id, {
          type: 'service',
          content: SERVICE,
          approve: true,
        }).expect(201)
      ).body;
      expect(entry.state).toBe('approved');

      const newPrice = { ...SERVICE, price: { kind: 'fixed', amountMinor: 90000 } };
      const pending: KnowledgeEntryDto = (
        await edit(cookie, workspace.id, entry.id, newPrice, 1).expect(200)
      ).body;
      expect(pending).toMatchObject({
        state: 'approved',
        content: { price: { amountMinor: 85000 } },
        pendingContent: { price: { amountMinor: 90000 } },
        pendingByName: 'owner',
      });
      const seenByAgent = await preview(agent, workspace.id, 'تنظيف');
      expect(seenByAgent.matches[0]?.entry).toMatchObject({
        content: { price: { amountMinor: 85000 } },
        pendingContent: null,
      });

      const applied: KnowledgeEntryDto = (
        await action(cookie, workspace.id, entry.id, 'approve', 2).expect(200)
      ).body;
      expect(applied).toMatchObject({
        content: { price: { amountMinor: 90000 } },
        pendingContent: null,
      });

      await edit(cookie, workspace.id, entry.id, SERVICE, 3).expect(200);
      const discarded: KnowledgeEntryDto = (
        await action(cookie, workspace.id, entry.id, 'discard-changes', 4).expect(200)
      ).body;
      expect(discarded).toMatchObject({
        content: { price: { amountMinor: 90000 } },
        pendingContent: null,
        version: 5,
      });
    });

    it('refuses stale versions and actions that do not fit the state', async () => {
      const { cookie, workspace } = await setup('owner');
      const entry: KnowledgeEntryDto = (
        await create(cookie, workspace.id, { type: 'service', content: SERVICE }).expect(201)
      ).body;

      await edit(cookie, workspace.id, entry.id, { ...SERVICE, name: 'تنظيف بشرة عميق' }, 1).expect(
        200,
      );
      const stale = await edit(cookie, workspace.id, entry.id, SERVICE, 1).expect(409);
      expect(stale.body.code).toBe(AuthErrorCode.KnowledgeVersionConflict);

      await action(cookie, workspace.id, entry.id, 'archive', 2).expect(200);
      const lateApproval = await action(cookie, workspace.id, entry.id, 'approve', 2).expect(409);
      expect(lateApproval.body.code).toBe(AuthErrorCode.KnowledgeVersionConflict);

      const archivedEdit = await edit(cookie, workspace.id, entry.id, SERVICE, 3).expect(409);
      expect(archivedEdit.body.code).toBe(AuthErrorCode.KnowledgeEntryArchived);
      expect(
        (await action(cookie, workspace.id, entry.id, 'approve', 3).expect(409)).body.code,
      ).toBe(AuthErrorCode.KnowledgeInvalidTransition);

      const approved: KnowledgeEntryDto = (
        await create(cookie, workspace.id, { type: 'faq', content: FAQ, approve: true }).expect(201)
      ).body;
      expect(
        (await action(cookie, workspace.id, approved.id, 'approve', 1).expect(409)).body.code,
      ).toBe(AuthErrorCode.KnowledgeInvalidTransition);
      expect(
        (await action(cookie, workspace.id, approved.id, 'discard-changes', 1).expect(409)).body
          .code,
      ).toBe(AuthErrorCode.KnowledgeInvalidTransition);
      expect(
        (await action(cookie, workspace.id, approved.id, 'restore', 1).expect(409)).body.code,
      ).toBe(AuthErrorCode.KnowledgeInvalidTransition);
    });

    it('lets Agents read but never change knowledge', async () => {
      const { cookie, workspace } = await setup('owner');
      const agent = await addAgent(cookie, workspace.id, 'agent');
      const entry: KnowledgeEntryDto = (
        await create(cookie, workspace.id, {
          type: 'service',
          content: SERVICE,
          approve: true,
        }).expect(201)
      ).body;

      const read: KnowledgeEntryDto = (
        await request(app.getHttpServer())
          .get(`${base(workspace.id)}/${entry.id}`)
          .set('Cookie', agent)
          .expect(200)
      ).body;
      expect(read.id).toBe(entry.id);

      const writes = [
        () => create(agent, workspace.id, { type: 'faq', content: FAQ }),
        () => edit(agent, workspace.id, entry.id, SERVICE, 1),
        () => action(agent, workspace.id, entry.id, 'approve', 1),
        () => action(agent, workspace.id, entry.id, 'archive', 1),
      ];
      const responses = await Promise.all(writes.map((write) => write().expect(403)));
      expect(responses.map((res) => res.body.code)).toEqual(
        writes.map(() => AuthErrorCode.InsufficientRole),
      );
      expect(await prisma.knowledgeEntry.count()).toBe(1);
    });

    it('never shows or changes another workspace’s knowledge', async () => {
      const a = await setup('owner-a');
      const b = await setup('owner-b');
      const entry: KnowledgeEntryDto = (
        await create(a.cookie, a.workspace.id, {
          type: 'service',
          content: SERVICE,
          approve: true,
        }).expect(201)
      ).body;

      // B's own workspace URL with A's entry id: not found.
      await request(app.getHttpServer())
        .get(`${base(b.workspace.id)}/${entry.id}`)
        .set('Cookie', b.cookie)
        .expect(404);
      await edit(b.cookie, b.workspace.id, entry.id, SERVICE, 1).expect(404);
      await action(b.cookie, b.workspace.id, entry.id, 'archive', 1).expect(404);
      expect((await list(b.cookie, b.workspace.id)).items).toEqual([]);
      expect((await preview(b.cookie, b.workspace.id, 'تنظيف بشرة')).matches).toEqual([]);

      // B using A's workspace URL is refused by membership.
      await request(app.getHttpServer())
        .get(base(a.workspace.id))
        .set('Cookie', b.cookie)
        .expect(403);
    });

    it('returns field codes for invalid content', async () => {
      const { cookie, workspace } = await setup('owner');
      const res = await create(cookie, workspace.id, {
        type: 'service',
        content: { ...SERVICE, name: 'x', price: { kind: 'range', minMinor: 9000, maxMinor: 100 } },
      }).expect(400);
      expect(res.body).toMatchObject({
        code: AuthErrorCode.ValidationError,
        details: {
          'content.name': [KnowledgeFieldError.TextLength],
          'content.price': [KnowledgeFieldError.PriceRangeOrder],
        },
      });
      await create(cookie, workspace.id, { type: 'recipe', content: {} }).expect(400);
    });
  });

  describe('FAQs, policies, archive and restore (US2)', () => {
    it('archives out of use at once and restores as a draft with the newest text', async () => {
      const { cookie, workspace } = await setup('owner');
      await create(cookie, workspace.id, { type: 'faq', content: FAQ, approve: true }).expect(201);
      const policy: KnowledgeEntryDto = (
        await create(cookie, workspace.id, {
          type: 'policy',
          content: POLICY,
          approve: true,
        }).expect(201)
      ).body;

      const cancel = await preview(cookie, workspace.id, 'ممكن الغي الحجز؟');
      expect(cancel.matches[0]?.entry.id).toBe(policy.id);
      expect((await preview(cookie, workspace.id, 'توصيل اشمون')).matches[0]?.entry.type).toBe(
        'faq',
      );

      const edited = { ...POLICY, body: 'يمكن الإلغاء قبل الموعد بيوم كامل.' };
      await edit(cookie, workspace.id, policy.id, edited, 1).expect(200);
      await action(cookie, workspace.id, policy.id, 'archive', 2).expect(200);
      expect((await preview(cookie, workspace.id, 'ممكن الغي الحجز؟')).matches).toEqual([]);
      expect((await list(cookie, workspace.id)).items.map((item) => item.type)).toEqual(['faq']);
      const archived = await list(cookie, workspace.id, '?state=archived');
      expect(archived.items.map((item) => item.id)).toEqual([policy.id]);

      const restored: KnowledgeEntryDto = (
        await action(cookie, workspace.id, policy.id, 'restore', 3).expect(200)
      ).body;
      expect(restored).toMatchObject({
        state: 'draft',
        content: { body: edited.body },
        pendingContent: null,
      });
      expect((await preview(cookie, workspace.id, 'ممكن الغي الحجز؟')).matches).toEqual([]);

      const actions = await prisma.auditLog.findMany({
        where: { targetId: policy.id },
        orderBy: { createdAt: 'asc' },
        select: { action: true },
      });
      expect(actions.map((row) => row.action)).toEqual([
        'knowledge_entry.approved',
        'knowledge_entry.archived',
        'knowledge_entry.restored',
      ]);
    });

    it('turns the onboarding step back to to-do when every approved entry is archived', async () => {
      const { cookie, workspace } = await setup('owner');
      const faq: KnowledgeEntryDto = (
        await create(cookie, workspace.id, { type: 'faq', content: FAQ, approve: true }).expect(201)
      ).body;
      expect(await onboardingKnowledge(cookie, workspace.id)).toBe('done');
      await action(cookie, workspace.id, faq.id, 'archive', 1).expect(200);
      expect(await onboardingKnowledge(cookie, workspace.id)).toBe('todo');
    });

    it('refuses new or restored entries past the workspace limit', async () => {
      const { cookie, workspace } = await setup('owner');
      const archived: KnowledgeEntryDto = (
        await create(cookie, workspace.id, { type: 'faq', content: FAQ }).expect(201)
      ).body;
      await action(cookie, workspace.id, archived.id, 'archive', 1).expect(200);
      await prisma.knowledgeEntry.createMany({
        data: Array.from({ length: 1000 }, () => ({
          tenantId: workspace.id,
          type: 'faq' as const,
          content: FAQ,
        })),
      });

      const res = await create(cookie, workspace.id, { type: 'faq', content: FAQ }).expect(409);
      expect(res.body.code).toBe(AuthErrorCode.KnowledgeLimitReached);
      expect(
        (await action(cookie, workspace.id, archived.id, 'restore', 2).expect(409)).body.code,
      ).toBe(AuthErrorCode.KnowledgeLimitReached);
      expect((await list(cookie, workspace.id, '?type=service')).counts).toMatchObject({
        active: 1000,
        limit: 1000,
      });
    });
  });

  describe('branches and closures (US3)', () => {
    it('validates branch hours and caps branches at 20', async () => {
      const { cookie, workspace } = await setup('owner');
      const badHours = await create(cookie, workspace.id, {
        type: 'branch',
        content: {
          ...BRANCH,
          workingHours: { sun: { mode: 'ranges', ranges: [{ open: '10:00', close: '10:00' }] } },
        },
      }).expect(400);
      expect(Object.keys(badHours.body.details)).toEqual(
        expect.arrayContaining(['content.workingHours.sun']),
      );

      await prisma.knowledgeEntry.createMany({
        data: Array.from({ length: 20 }, () => ({
          tenantId: workspace.id,
          type: 'branch' as const,
          content: BRANCH,
        })),
      });
      expect(
        (await create(cookie, workspace.id, { type: 'branch', content: BRANCH }).expect(409)).body
          .code,
      ).toBe(AuthErrorCode.KnowledgeLimitReached);
    });

    it('ties closures to an active branch of the same workspace and hides them when the branch is archived', async () => {
      const { cookie, workspace } = await setup('owner');
      const other = await setup('other');
      const today = todayIn('Africa/Cairo');
      const branch: KnowledgeEntryDto = (
        await create(cookie, workspace.id, {
          type: 'branch',
          content: BRANCH,
          approve: true,
        }).expect(201)
      ).body;
      const foreignBranch: KnowledgeEntryDto = (
        await create(other.cookie, other.workspace.id, {
          type: 'branch',
          content: BRANCH,
          approve: true,
        }).expect(201)
      ).body;

      const foreign = await create(
        cookie,
        workspace.id,
        closure(foreignBranch.id, today, today),
      ).expect(422);
      expect(foreign.body.code).toBe(AuthErrorCode.KnowledgeBranchInvalid);

      const tomorrow: KnowledgeEntryDto = (
        await create(
          cookie,
          workspace.id,
          closure(branch.id, addDays(today, 1), addDays(today, 2)),
        ).expect(201)
      ).body;
      expect(tomorrow.closureStatus).toBe('upcoming');
      const past: KnowledgeEntryDto = (
        await create(
          cookie,
          workspace.id,
          closure(null, addDays(today, -5), addDays(today, -1)),
        ).expect(201)
      ).body;
      expect(past.closureStatus).toBe('past');
      const far: KnowledgeEntryDto = (
        await create(
          cookie,
          workspace.id,
          closure(null, addDays(today, 40), addDays(today, 41)),
        ).expect(201)
      ).body;

      const before = await preview(cookie, workspace.id, 'انتم فاتحين؟');
      expect(before.closures.map((entry) => entry.id)).toEqual([tomorrow.id]);
      expect(before.closures[0]?.branchName).toBe(BRANCH.name);
      expect(before.closures.map((entry) => entry.id)).not.toContain(far.id);
      // Asking about the holiday by name finds the current closure but never the past one.
      const byName = await preview(cookie, workspace.id, 'اجازه العيد');
      expect(byName.matches.map((match) => match.entry.id)).toEqual(
        expect.arrayContaining([tomorrow.id]),
      );
      expect(byName.matches.map((match) => match.entry.id)).not.toContain(past.id);

      await action(cookie, workspace.id, branch.id, 'archive', 1).expect(200);
      const after = await preview(cookie, workspace.id, 'اجازه العيد');
      expect(after.closures).toEqual([]);
      expect(after.matches.map((match) => match.entry.id)).not.toContain(tomorrow.id);
      const archivedBranch = await create(
        cookie,
        workspace.id,
        closure(branch.id, today, today),
      ).expect(422);
      expect(archivedBranch.body.code).toBe(AuthErrorCode.KnowledgeBranchInvalid);
    });
  });

  describe('match preview (US4)', () => {
    it('matches spelling variants and ranks the closest entry first', async () => {
      const { cookie, workspace } = await setup('owner');
      const facial: KnowledgeEntryDto = (
        await create(cookie, workspace.id, {
          type: 'service',
          content: SERVICE,
          approve: true,
        }).expect(201)
      ).body;
      await create(cookie, workspace.id, {
        type: 'service',
        approve: true,
        content: { ...SERVICE, name: 'إزالة الشعر بالليزر', description: null, group: 'ليزر' },
      }).expect(201);
      const stay: KnowledgeEntryDto = (
        await create(cookie, workspace.id, {
          type: 'faq',
          approve: true,
          content: { question: 'هل تتوفر الإقامة للمرضى؟', answer: 'نعم، الإقامة متاحة.' },
        }).expect(201)
      ).body;

      expect((await preview(cookie, workspace.id, 'الاقامه متاحه؟')).matches[0]?.entry.id).toBe(
        stay.id,
      );
      expect((await preview(cookie, workspace.id, 'اسعار تنظيف البشرة')).matches[0]?.entry.id).toBe(
        facial.id,
      );
      expect((await preview(cookie, workspace.id, 'How much is a pedicure?')).matches).toEqual([]);
    });

    it('finds the expected entry for at least 90% of a mixed Arabic and English question set (SC-003)', async () => {
      const { cookie, workspace } = await setup('owner');
      const fixtures: Record<string, object> = {
        facial: fixtureService('تنظيف بشرة', 'Facial cleansing, تنظيف عميق للوجه'),
        laser: fixtureService('إزالة الشعر بالليزر', 'Laser hair removal'),
        haircut: fixtureService('قص شعر', 'Haircut and styling'),
        nails: fixtureService('مانيكير وباديكير', 'Manicure and pedicure'),
        bridal: fixtureService('ميكب عرايس', 'مكياج العروسة يوم الفرح، bridal makeup'),
        delivery: {
          type: 'faq',
          content: {
            question: 'هل يوجد توصيل لأشمون؟',
            answer: 'نعم، التوصيل لأشمون متاح. Delivery to Ashmoun available.',
          },
        },
        parking: {
          type: 'faq',
          content: {
            question: 'هل يوجد مكان للسيارات؟',
            answer: 'يوجد جراج لركن العربية أمام المركز. Parking available.',
          },
        },
        kids: {
          type: 'faq',
          content: { question: 'هل تستقبلون الأطفال؟', answer: 'نعم، الأطفال مع ولي الأمر.' },
        },
        cancel: {
          type: 'policy',
          content: {
            kind: 'cancellation',
            title: 'سياسة الإلغاء',
            body: 'الإلغاء قبل الموعد بيوم.',
          },
        },
        payment: {
          type: 'policy',
          content: { kind: 'payment', title: 'طرق الدفع', body: 'نقبل الكاش والبطاقات.' },
        },
        booking: {
          type: 'policy',
          content: { kind: 'booking', title: 'الحجز', body: 'الحجز بالتليفون أو الواتساب.' },
        },
        branch: {
          type: 'branch',
          content: {
            ...BRANCH,
            name: 'فرع شبين الكوم',
            area: 'شبين الكوم',
            streetAddress: 'شارع الجيش',
          },
        },
      };
      const created = await Promise.all(
        Object.entries(fixtures).map(async ([key, body]) => {
          const res = await create(cookie, workspace.id, { ...body, approve: true }).expect(201);
          const entry: KnowledgeEntryDto = res.body;
          return [key, entry.id] as const;
        }),
      );
      const ids: Record<string, string> = Object.fromEntries(created);

      const questions: [string, string][] = [
        ['بكام تنظيف البشرة؟', 'facial'],
        ['سعر الليزر كام', 'laser'],
        ['عايزة اعمل ليزر للشعر', 'laser'],
        ['How much is a haircut?', 'haircut'],
        ['فيه باديكير؟', 'nails'],
        ['ميكب العروسه بكام', 'bridal'],
        ['بتوصلوا اشمون؟', 'delivery'],
        ['Do you deliver to Ashmoun?', 'delivery'],
        ['فيه مكان اركن العربيه؟', 'parking'],
        ['Is there parking?', 'parking'],
        ['الاطفال مسموح؟', 'kids'],
        ['ممكن الغي الحجز؟', 'cancel'],
        ['Can I cancel?', 'cancel'],
        ['بتقبلوا فيزا؟', 'payment'],
        ['ادفع كاش ولا كارت', 'payment'],
        ['ازاي احجز ميعاد', 'booking'],
        ['عنوان فرع شبين فين', 'branch'],
        ['laser hair removal price', 'laser'],
        ['مانيكير', 'nails'],
        ['facial price', 'facial'],
      ];
      const results = await Promise.all(
        questions.map(([question]) => preview(cookie, workspace.id, question)),
      );
      const misses = questions
        .filter(
          ([, key], index) => !results[index]?.matches.some((match) => match.entry.id === ids[key]),
        )
        .map(([question]) => question);
      expect(misses.length, `missed: ${misses.join(' | ')}`).toBeLessThanOrEqual(2);
    });

    it('answers within a second for a workspace with 1,000 entries (SC-004)', async () => {
      const { cookie, workspace } = await setup('owner');
      await prisma.knowledgeEntry.createMany({
        data: Array.from({ length: 1000 }, (_, index) => ({
          tenantId: workspace.id,
          type: 'faq' as const,
          state: 'approved' as const,
          content: {
            question: `سؤال رقم ${String(index)} عن الخدمة`,
            answer: 'إجابة معتمدة عن الخدمة والمواعيد.',
          },
          searchText: `سوال رقم ${String(index)} خدمه اجابه معتمده مواعيد`,
        })),
      });
      const started = performance.now();
      const result = await preview(cookie, workspace.id, 'مواعيد الخدمة');
      expect(performance.now() - started).toBeLessThan(1000);
      expect(result.matches).toHaveLength(5);
    });

    it('refuses an empty question', async () => {
      const { cookie, workspace } = await setup('owner');
      const responses = await Promise.all(
        ['', '؟!...'].map((question) =>
          request(app.getHttpServer())
            .post(`${base(workspace.id)}/preview`)
            .set('Cookie', cookie)
            .set(CSRF_HEADER)
            .send({ question })
            .expect(400),
        ),
      );
      expect(responses.map((res) => res.body.code)).toEqual([
        AuthErrorCode.ValidationError,
        AuthErrorCode.ValidationError,
      ]);
    });
  });
});
