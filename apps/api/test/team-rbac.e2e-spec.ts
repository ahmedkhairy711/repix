import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { AuthErrorCode, TenantRole } from '@repix/contracts';
import type {
  CreatedWorkspaceInvitationDto,
  PendingUserInvitationListResponseDto,
  SessionStateDto,
  WorkspaceInvitationListResponseDto,
  WorkspaceMemberDto,
  WorkspaceMemberListResponseDto,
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

describe('Tenant Membership, Team Invitations & RBAC (e2e)', () => {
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

  it('completes Google-verified invitation lifecycle (token link + returnTo + superseding invite + email mismatch rejection)', async () => {
    const { sessionCookie: ownerCookie, workspace } = await createOwnerWorkspace(
      {
        providerAccountId: 'sub-owner-a',
        email: 'owner@noorclinic.eg',
        emailVerified: true,
        fullName: 'Dr. Noor',
        avatarUrl: null,
      },
      'Noor Clinic',
    );

    // First invite for Sara as Agent
    const firstInviteRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/invitations`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({ email: 'Sara.Agent@noorclinic.eg', role: TenantRole.Agent })
      .expect(201);

    const firstInvite: CreatedWorkspaceInvitationDto = firstInviteRes.body;
    const firstToken = new URL(firstInvite.inviteUrl).searchParams.get('token') ?? '';
    expect(firstToken.length).toBeGreaterThan(20);
    expect(mailOutbox.getLatestInvitationForEmail('sara.agent@noorclinic.eg')?.role).toBe(
      TenantRole.Agent,
    );

    // Re-inviting same email supersedes prior pending invite cleanly
    const secondInviteRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/invitations`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({ email: 'sara.agent@noorclinic.eg', role: TenantRole.Admin })
      .expect(201);

    const secondInvite: CreatedWorkspaceInvitationDto = secondInviteRes.body;
    const secondToken = new URL(secondInvite.inviteUrl).searchParams.get('token') ?? '';

    const pendingListRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspace.id}/invitations`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const pendingList: WorkspaceInvitationListResponseDto = pendingListRes.body;
    expect(pendingList.items).toHaveLength(1);
    expect(pendingList.items[0]?.id).toBe(secondInvite.id);
    expect('inviteUrl' in (pendingList.items[0] ?? {})).toBe(false);

    // Superseded first token is rejected with 410
    const { sessionCookie: saraCookie, redirectLocation } = await signInWithGoogle(
      {
        providerAccountId: 'sub-sara',
        email: 'sara.agent@noorclinic.eg',
        emailVerified: true,
        fullName: 'Sara Reception',
        avatarUrl: 'https://lh3.googleusercontent.com/a/sara',
      },
      { returnTo: `/invitations/accept?token=${secondToken}` },
    );
    expect(redirectLocation).toBe(
      `http://localhost:5173/invitations/accept?token=${encodeURIComponent(secondToken)}`,
    );

    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', saraCookie)
      .set(CSRF_HEADER)
      .send({ token: firstToken })
      .expect(410);

    // Wrong Google account cannot redeem Sara's invitation (403 INVITATION_EMAIL_MISMATCH)
    const { sessionCookie: intruderCookie } = await signInWithGoogle({
      providerAccountId: 'sub-intruder',
      email: 'intruder@somewhere.com',
      emailVerified: true,
      fullName: 'Intruder',
      avatarUrl: null,
    });
    const mismatchRes = await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', intruderCookie)
      .set(CSRF_HEADER)
      .send({ token: secondToken })
      .expect(403);
    expect(mismatchRes.body.code).toBe(AuthErrorCode.InvitationEmailMismatch);

    // Sara sees her pending invitation on GET /api/v1/invitations/mine
    const mineRes = await request(app.getHttpServer())
      .get('/api/v1/invitations/mine')
      .set('Cookie', saraCookie)
      .expect(200);
    const mine: PendingUserInvitationListResponseDto = mineRes.body;
    expect(mine.items).toHaveLength(1);
    expect(mine.items[0]?.workspaceName).toBe('Noor Clinic');

    // Sara accepts via token and immediately enters Noor Clinic as Admin
    const acceptRes = await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', saraCookie)
      .set(CSRF_HEADER)
      .send({ token: secondToken })
      .expect(200);
    const acceptedSession: SessionStateDto = acceptRes.body;
    expect(acceptedSession.activeWorkspace?.id).toBe(workspace.id);
    expect(acceptedSession.activeWorkspace?.role).toBe(TenantRole.Admin);

    // Re-inviting an already active member returns 409 MEMBER_ALREADY_ACTIVE
    const dupRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspace.id}/invitations`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({ email: 'sara.agent@noorclinic.eg', role: TenantRole.Agent })
      .expect(409);
    expect(dupRes.body.code).toBe(AuthErrorCode.MemberAlreadyActive);
  });

  it('enforces Owner > Admin > Agent hierarchy, last-owner protection, session de-scoping, and cross-tenant 403 isolation', async () => {
    // Workspace A (Owner + Admin + Agent) and Workspace B (separate tenant)
    const { sessionCookie: ownerACookie, workspace: workspaceA } = await createOwnerWorkspace(
      {
        providerAccountId: 'sub-owner-1',
        email: 'owner@alpha.eg',
        emailVerified: true,
        fullName: 'Alpha Owner',
        avatarUrl: null,
      },
      'Alpha Beauty',
    );

    const { sessionCookie: ownerBCookie, workspace: workspaceB } = await createOwnerWorkspace(
      {
        providerAccountId: 'sub-owner-b',
        email: 'owner@beta.eg',
        emailVerified: true,
        fullName: 'Beta Owner',
        avatarUrl: null,
      },
      'Beta Store',
    );

    // Invite Admin & Agent into Workspace A (Agent also owns Workspace B to test multi-workspace revocation)
    const adminInviteRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceA.id}/invitations`)
      .set('Cookie', ownerACookie)
      .set(CSRF_HEADER)
      .send({ email: 'admin@alpha.eg', role: TenantRole.Admin })
      .expect(201);
    const { sessionCookie: adminACookie } = await signInWithGoogle({
      providerAccountId: 'sub-admin-1',
      email: 'admin@alpha.eg',
      emailVerified: true,
      fullName: 'Alpha Admin',
      avatarUrl: null,
    });
    await request(app.getHttpServer())
      .post(`/api/v1/invitations/${String(adminInviteRes.body.id)}/accept`)
      .set('Cookie', adminACookie)
      .set(CSRF_HEADER)
      .expect(200);

    // Invite Beta Owner as an Agent inside Workspace A as well!
    const agentInviteRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceA.id}/invitations`)
      .set('Cookie', ownerACookie)
      .set(CSRF_HEADER)
      .send({ email: 'owner@beta.eg', role: TenantRole.Agent })
      .expect(201);

    // Unassociated third user in Workspace C for pure cross-tenant negative tests
    const { sessionCookie: outsiderCookie } = await createOwnerWorkspace(
      {
        providerAccountId: 'sub-outsider',
        email: 'outsider@gamma.eg',
        emailVerified: true,
        fullName: 'Outsider',
        avatarUrl: null,
      },
      'Gamma Restaurant',
    );

    // Cross-tenant negative checks: Outsider gets 403 TENANT_ACCESS_DENIED on Workspace A
    const crossList = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceA.id}/members`)
      .set('Cookie', outsiderCookie)
      .expect(403);
    expect(crossList.body.code).toBe(AuthErrorCode.TenantAccessDenied);

    const crossInvite = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceA.id}/invitations`)
      .set('Cookie', outsiderCookie)
      .set(CSRF_HEADER)
      .send({ email: 'hack@gamma.eg', role: TenantRole.Owner })
      .expect(403);
    expect(crossInvite.body.code).toBe(AuthErrorCode.TenantAccessDenied);

    // Beta Owner accepts Agent invite into Workspace A (now activeWorkspace = Workspace A, role = agent)
    await request(app.getHttpServer())
      .post(`/api/v1/invitations/${String(agentInviteRes.body.id)}/accept`)
      .set('Cookie', ownerBCookie)
      .set(CSRF_HEADER)
      .expect(200);

    // Agent CAN list active members of Workspace A
    const rosterRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceA.id}/members`)
      .set('Cookie', ownerBCookie)
      .expect(200);
    const roster: WorkspaceMemberListResponseDto = rosterRes.body;
    expect(roster.items).toHaveLength(3);

    const ownerMember = roster.items.find((m) => m.email === 'owner@alpha.eg')!;
    const adminMember = roster.items.find((m) => m.email === 'admin@alpha.eg')!;
    const agentMember = roster.items.find((m) => m.email === 'owner@beta.eg')!;

    // Agent CANNOT list invitations, create invitations, update roles, or revoke members (403 INSUFFICIENT_ROLE)
    const agentInvitesDenied = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceA.id}/invitations`)
      .set('Cookie', ownerBCookie)
      .expect(403);
    expect(agentInvitesDenied.body.code).toBe(AuthErrorCode.InsufficientRole);

    const agentCreateDenied = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceA.id}/invitations`)
      .set('Cookie', ownerBCookie)
      .set(CSRF_HEADER)
      .send({ email: 'new@alpha.eg', role: TenantRole.Agent })
      .expect(403);
    expect(agentCreateDenied.body.code).toBe(AuthErrorCode.InsufficientRole);

    // Admin CANNOT invite Owner, promote anyone to Owner, modify Owner, or revoke Owner (403 INSUFFICIENT_ROLE)
    const adminInviteOwner = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceA.id}/invitations`)
      .set('Cookie', adminACookie)
      .set(CSRF_HEADER)
      .send({ email: 'coowner@alpha.eg', role: TenantRole.Owner })
      .expect(403);
    expect(adminInviteOwner.body.code).toBe(AuthErrorCode.InsufficientRole);

    const adminSelfPromote = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceA.id}/members/${adminMember.id}`)
      .set('Cookie', adminACookie)
      .set(CSRF_HEADER)
      .send({ role: TenantRole.Owner })
      .expect(403);
    expect(adminSelfPromote.body.code).toBe(AuthErrorCode.InsufficientRole);

    const adminDemoteOwner = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceA.id}/members/${ownerMember.id}`)
      .set('Cookie', adminACookie)
      .set(CSRF_HEADER)
      .send({ role: TenantRole.Agent })
      .expect(403);
    expect(adminDemoteOwner.body.code).toBe(AuthErrorCode.InsufficientRole);

    const adminRevokeOwner = await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${workspaceA.id}/members/${ownerMember.id}`)
      .set('Cookie', adminACookie)
      .set(CSRF_HEADER)
      .expect(403);
    expect(adminRevokeOwner.body.code).toBe(AuthErrorCode.InsufficientRole);

    // Sole Owner CANNOT demote or revoke themselves (409 LAST_WORKSPACE_OWNER)
    const lastOwnerDemote = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceA.id}/members/${ownerMember.id}`)
      .set('Cookie', ownerACookie)
      .set(CSRF_HEADER)
      .send({ role: TenantRole.Admin })
      .expect(409);
    expect(lastOwnerDemote.body.code).toBe(AuthErrorCode.LastWorkspaceOwner);

    const lastOwnerRevoke = await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${workspaceA.id}/members/${ownerMember.id}`)
      .set('Cookie', ownerACookie)
      .set(CSRF_HEADER)
      .expect(409);
    expect(lastOwnerRevoke.body.code).toBe(AuthErrorCode.LastWorkspaceOwner);

    // Admin CAN update Agent -> Admin and revoke Agent
    const promoteAgentRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceA.id}/members/${agentMember.id}`)
      .set('Cookie', adminACookie)
      .set(CSRF_HEADER)
      .send({ role: TenantRole.Admin })
      .expect(200);
    const promotedAgent: WorkspaceMemberDto = promoteAgentRes.body;
    expect(promotedAgent.role).toBe(TenantRole.Admin);

    // Admin revokes agentMember from Workspace A -> immediately de-scopes session back to Workspace B!
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${workspaceA.id}/members/${agentMember.id}`)
      .set('Cookie', adminACookie)
      .set(CSRF_HEADER)
      .expect(204);

    // Subsequent Workspace A request by revoked user fails immediately with 403 TENANT_ACCESS_DENIED
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceA.id}/members`)
      .set('Cookie', ownerBCookie)
      .expect(403);

    // Meanwhile their existing session automatically fell back to Workspace B without losing Workspace B!
    const meAfterRevoke = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', ownerBCookie)
      .expect(200);
    const meState: SessionStateDto = meAfterRevoke.body;
    expect(meState.activeWorkspace?.id).toBe(workspaceB.id);
    expect(meState.workspaces.map((w) => w.id)).toEqual([workspaceB.id]);

    // Re-inviting previously revoked user reactivates their membership cleanly
    const reinviteRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceA.id}/invitations`)
      .set('Cookie', ownerACookie)
      .set(CSRF_HEADER)
      .send({ email: 'owner@beta.eg', role: TenantRole.Agent })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/invitations/${String(reinviteRes.body.id)}/accept`)
      .set('Cookie', ownerBCookie)
      .set(CSRF_HEADER)
      .expect(200);

    // Audit trail recorded all denials and mutations
    const audits = await prisma.auditLog.findMany({ select: { action: true, outcome: true } });
    expect(audits).toEqual(
      expect.arrayContaining([
        { action: AuditAction.WorkspaceAccessDenied, outcome: 'denied' },
        { action: AuditAction.WorkspaceRoleDenied, outcome: 'denied' },
        { action: AuditAction.MemberInvited, outcome: 'success' },
        { action: AuditAction.MemberInvitationAccepted, outcome: 'success' },
        { action: AuditAction.MemberRoleUpdated, outcome: 'success' },
        { action: AuditAction.MemberRevoked, outcome: 'success' },
      ]),
    );
  });
});
