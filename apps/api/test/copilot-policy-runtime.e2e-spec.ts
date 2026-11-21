import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import {
  ActionHttpMethod,
  ActionRiskTier,
  AuthErrorCode,
  ExecutionMode,
  ExternalSystemEnvironment,
  PolicyOperator,
  PolicyRuleEffect,
  TenantRole,
} from '@repix/contracts';
import type {
  ActionDefinitionDto,
  ActionPolicyRuleDto,
  CreatedWorkspaceInvitationDto,
  ExternalSystemWithSecretsDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import { SignJWT } from 'jose';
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

describe('Policy Engine, Approvals & Copilot Runtime (016 + 017 e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();
  let seq = 0;

  async function signIn(email: string, fullName: string): Promise<string> {
    seq += 1;
    const code = `google-cpr-code-${seq}`;
    fakeGoogle.registerCode(code, {
      providerAccountId: `google-sub-cpr-${seq}`,
      email,
      emailVerified: true,
      fullName,
      avatarUrl: null,
    });
    const start = await request(app.getHttpServer()).get('/api/v1/auth/google/start').expect(302);
    const location = start.headers.location;
    if (typeof location !== 'string') {
      throw new Error('Expected redirect location');
    }
    const state = new URL(location).searchParams.get('state') ?? '';
    const oauthCookie = extractNamedCookie(start.headers['set-cookie'], 'repix_oauth_state');
    const cb = await request(app.getHttpServer())
      .get('/api/v1/auth/google/callback')
      .query({ code, state })
      .set('Cookie', oauthCookie)
      .expect(302);
    return extractNamedCookie(cb.headers['set-cookie'], 'repix_session');
  }

  async function createWorkspace(cookie: string, name: string): Promise<WorkspaceSummaryDto> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', cookie)
      .set(CSRF_HEADER)
      .send({ name })
      .expect(201);
    const ws: WorkspaceSummaryDto = res.body;
    return ws;
  }

  async function addWorkspaceMember(
    ownerCookie: string,
    workspaceId: string,
    email: string,
    fullName: string,
    role: TenantRole,
  ): Promise<string> {
    const inv = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({ email, role })
      .expect(201);
    const created: CreatedWorkspaceInvitationDto = inv.body;
    const token = new URL(created.inviteUrl).searchParams.get('token') ?? '';
    const memberCookie = await signIn(email, fullName);
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', memberCookie)
      .set(CSRF_HEADER)
      .send({ token })
      .expect(200);
    return memberCookie;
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
  });

  beforeEach(async () => {
    throttlerStorage.reset();
    await prisma.approvalRequest.deleteMany();
    await prisma.actionExecution.deleteMany();
    await prisma.copilotRun.deleteMany();
    await prisma.copilotSession.deleteMany();
    await prisma.actionPolicyRule.deleteMany();
    await prisma.actionDefinition.deleteMany();
    await prisma.externalSystem.deleteMany();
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

  it('enforces tenant isolation & role RBAC on policy rules and rejects invalid Host JWT on copilot runtime', async () => {
    const ownerA = await signIn('owner-a-cpr@example.com', 'Owner A');
    const wsA = await createWorkspace(ownerA, 'Tenant A CRM');
    const agentA = await addWorkspaceMember(
      ownerA,
      wsA.id,
      'agent-a-cpr@example.com',
      'Agent A',
      TenantRole.Agent,
    );

    const ownerB = await signIn('owner-b-cpr@example.com', 'Owner B');
    const wsB = await createWorkspace(ownerB, 'Tenant B CRM');

    // Create Level 3 system in Tenant A
    const sysRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.id}/external-systems`)
      .set('Cookie', ownerA)
      .set(CSRF_HEADER)
      .send({
        name: 'Laravel CRM A',
        environment: ExternalSystemEnvironment.Staging,
        executionMode: ExecutionMode.ServerActAs,
        baseUrl: 'https://crm-a.example.com',
      })
      .expect(201);
    const createdSys: ExternalSystemWithSecretsDto = sysRes.body;

    // Create Action in Tenant A
    const actRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.id}/external-systems/${createdSys.system.id}/actions`)
      .set('Cookie', ownerA)
      .set(CSRF_HEADER)
      .send({
        slug: 'create_invoice',
        displayNameAr: 'إنشاء فاتورة',
        displayNameEn: 'Create Invoice',
        description: 'Creates an invoice in Laravel CRM',
        httpMethod: ActionHttpMethod.Post,
        pathTemplate: '/api/invoices',
        inputSchemaJson: { type: 'object', properties: { discount_pct: { type: 'number' } } },
        riskTier: ActionRiskTier.Tier1WriteLow,
        isEnabled: true,
      })
      .expect(201);
    const action: ActionDefinitionDto = actRes.body;

    // Owner A creates a Tier 2 escalation policy rule
    const ruleRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.id}/actions/${action.id}/policy-rules`)
      .set('Cookie', ownerA)
      .set(CSRF_HEADER)
      .send({
        name: 'High Discount Escalation',
        conditions: [{ field: 'input.discount_pct', operator: PolicyOperator.Gt, value: 10 }],
        effect: PolicyRuleEffect.RequireApproval,
        approverRoles: ['sales_manager'],
      })
      .expect(201);
    const rule: ActionPolicyRuleDto = ruleRes.body;
    expect(rule.effect).toBe(PolicyRuleEffect.RequireApproval);

    // Agent A cannot create or delete policy rules (403)
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.id}/actions/${action.id}/policy-rules/${rule.id}`)
      .set('Cookie', agentA)
      .set(CSRF_HEADER)
      .expect(403);

    // Cross-tenant negative test: Owner B cannot read or delete Tenant A's policy rule
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsB.id}/actions/${action.id}/policy-rules`)
      .set('Cookie', ownerB)
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsB.id}/actions/${action.id}/policy-rules/${rule.id}`)
      .set('Cookie', ownerB)
      .set(CSRF_HEADER)
      .expect(404);

    // Copilot Runtime: Forged Host JWT MUST be rejected
    const forgedJwt = await new SignJWT({ sub: 'emp-1', roles: ['sales_manager'] })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode('wrong-secret-key-not-matching-system'));

    const forgedRes = await request(app.getHttpServer())
      .post('/api/v1/copilot/approvals/pending')
      .send({
        publicKey: createdSys.system.publicKey,
        identityToken: forgedJwt,
      })
      .expect(401);
    const forgedBody: { code: string } = forgedRes.body;
    expect(forgedBody.code).toBe(AuthErrorCode.Unauthenticated);

    // Valid Host JWT signed with generated jwtSigningSecret succeeds
    const validJwt = await new SignJWT({ sub: 'mgr-1', roles: ['sales_manager'] })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode(createdSys.generatedSecrets.jwtSigningSecret ?? ''));

    const pendingRes = await request(app.getHttpServer())
      .post('/api/v1/copilot/approvals/pending')
      .send({
        publicKey: createdSys.system.publicKey,
        identityToken: validJwt,
      })
      .expect(200);
    expect(pendingRes.body).toEqual([]);
  });
});
