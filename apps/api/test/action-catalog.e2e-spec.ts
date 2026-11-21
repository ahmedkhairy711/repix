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
  TenantRole,
} from '@repix/contracts';
import type {
  ActionDefinitionDto,
  CreatedWorkspaceInvitationDto,
  ExternalSystemDto,
  ExternalSystemWithSecretsDto,
  ImportOpenApiResultDto,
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

describe('Action Catalog & External Systems (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();
  let seq = 0;

  async function signIn(email: string, fullName: string): Promise<string> {
    seq += 1;
    const code = `google-ac-code-${seq}`;
    fakeGoogle.registerCode(code, {
      providerAccountId: `google-sub-ac-${seq}`,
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
    const state = new URL(location).searchParams.get('state');
    const stateCookie = extractNamedCookie(start.headers['set-cookie'], 'repix_oauth_state');
    const cb = await request(app.getHttpServer())
      .get(`/api/v1/auth/google/callback?code=${code}&state=${state ?? ''}`)
      .set('Cookie', stateCookie)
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

  async function inviteAndJoin(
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

  it('supports progressive 3-level system creation, SSRF URL blocking, OpenAPI disabled-by-default import, Agent filtering, and cross-tenant isolation', async () => {
    const ownerCookie = await signIn('owner-ac@example.com', 'Owner AC');
    const wsA = await createWorkspace(ownerCookie, 'Laravel CRM Co');
    const agentCookie = await inviteAndJoin(
      ownerCookie,
      wsA.id,
      'agent-ac@example.com',
      'Agent AC',
      TenantRole.Agent,
    );
    const otherOwnerCookie = await signIn('owner-other@example.com', 'Other Owner');
    await createWorkspace(otherOwnerCookie, 'Other Co');

    // Block SSRF metadata URL
    const blockedRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.id}/external-systems`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        name: 'Bad System',
        environment: ExternalSystemEnvironment.Staging,
        executionMode: ExecutionMode.ServerActAs,
        baseUrl: 'http://169.254.169.254/latest',
      })
      .expect(400);
    expect(blockedRes.body.code).toBe(AuthErrorCode.ExternalSystemUrlBlocked);

    // Level 1: Browser Proxy
    const createdRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.id}/external-systems`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        name: 'Acme Laravel CRM',
        environment: ExternalSystemEnvironment.Staging,
        executionMode: ExecutionMode.BrowserProxy,
        baseUrl: 'https://staging-crm.acme.com',
      })
      .expect(201);
    const created: ExternalSystemWithSecretsDto = createdRes.body;
    expect(created.system.executionMode).toBe(ExecutionMode.BrowserProxy);
    expect(created.generatedSecrets.signingSecret).toBeTruthy();
    expect(created.generatedSecrets.serviceApiKey).toBeUndefined();

    // Subsequent GET never returns raw secret
    const getRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const fetched: ExternalSystemDto = getRes.body;
    expect(fetched.hasSigningSecret).toBe(true);
    expect(JSON.stringify(getRes.body)).not.toContain(
      created.generatedSecrets.signingSecret ?? 'x',
    );

    // Upgrade to Level 3 (Server Act-As) -> auto-generates service & JWT secrets once
    const upgradedRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        executionMode: ExecutionMode.ServerActAs,
        expectedVersion: 1,
      })
      .expect(200);
    const upgraded: ExternalSystemWithSecretsDto = upgradedRes.body;
    expect(upgraded.system.executionMode).toBe(ExecutionMode.ServerActAs);
    expect(upgraded.generatedSecrets.serviceApiKey).toBeTruthy();
    expect(upgraded.generatedSecrets.jwtSigningSecret).toBeTruthy();

    // Import OpenAPI 3.0 -> all created actions start disabled
    const importRes = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}/actions/import-openapi`,
      )
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        specContent: JSON.stringify({
          openapi: '3.0.3',
          info: { title: 'CRM', version: '1.0' },
          paths: {
            '/api/repix/customers': {
              get: { operationId: 'search_customers', summary: 'Search customers' },
            },
            '/api/repix/quotes': {
              post: { operationId: 'create_quote', summary: 'Create quote' },
            },
          },
        }),
      })
      .expect(200);
    const imported: ImportOpenApiResultDto = importRes.body;
    expect(imported.importedCount).toBe(2);
    expect(imported.actions.every((a) => !a.isEnabled)).toBe(true);

    // Agent sees 0 actions while all are disabled
    const agentEmptyRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}/actions`)
      .set('Cookie', agentCookie)
      .expect(200);
    expect(agentEmptyRes.body).toEqual([]);

    // Owner enables one action manually
    const manualRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}/actions`)
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        slug: 'get_invoice',
        displayNameAr: 'عرض الفاتورة',
        displayNameEn: 'Get invoice',
        description: 'Fetch a single invoice',
        httpMethod: ActionHttpMethod.Get,
        pathTemplate: '/api/repix/invoices/{id}',
        inputSchemaJson: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
        },
        outputAllowlist: ['id', 'total'],
        riskTier: ActionRiskTier.Tier0Read,
        isEnabled: true,
      })
      .expect(201);
    const manual: ActionDefinitionDto = manualRes.body;
    expect(manual.isEnabled).toBe(true);

    // Agent now sees only the 1 enabled action, and cannot mutate
    const agentVisibleRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}/actions`)
      .set('Cookie', agentCookie)
      .expect(200);
    expect(agentVisibleRes.body).toHaveLength(1);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.id}/external-systems`)
      .set('Cookie', agentCookie)
      .set(CSRF_HEADER)
      .send({
        name: 'Blocked Agent System',
        environment: ExternalSystemEnvironment.Staging,
        executionMode: ExecutionMode.BrowserProxy,
        baseUrl: 'https://agent.acme.com',
      })
      .expect(403);

    // Bulk enable all Tier 0 Read actions in one call (`020-copilot-enterprise-suite`)
    const bulkRes = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}/actions/bulk-toggle`,
      )
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({ tierFilter: ActionRiskTier.Tier0Read, isEnabled: true })
      .expect(200);
    expect(bulkRes.body.updatedCount).toBeGreaterThanOrEqual(1);

    // Agent cannot bulk toggle actions
    await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}/actions/bulk-toggle`,
      )
      .set('Cookie', agentCookie)
      .set(CSRF_HEADER)
      .send({ tierFilter: ActionRiskTier.Tier0Read, isEnabled: false })
      .expect(403);

    // System Audit Summary endpoint returns KPIs for workspace members
    const auditRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}/audit`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(auditRes.body).toMatchObject({
      totalExecutions: 0,
      completedCount: 0,
      failedCount: 0,
      recentExecutions: [],
    });

    // Dry-run simulator verifies resolved path, policy decision, and allowlist redaction without egress
    const dryRunRes = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}/actions/${manual.id}/dry-run`,
      )
      .set('Cookie', ownerCookie)
      .set(CSRF_HEADER)
      .send({
        sampleParams: { id: 'INV-99' },
        sampleResponse: { id: 'INV-99', total: 500, secret_profit: 9999 },
      })
      .expect(200);
    expect(dryRunRes.body).toMatchObject({
      method: ActionHttpMethod.Get,
      resolvedPath: '/api/repix/invoices/INV-99',
      policyOutcome: 'auto_execute',
      redactedOutput: { id: 'INV-99', total: 500 },
    });
    expect(dryRunRes.body.redactedOutput).not.toHaveProperty('secret_profit');

    // Cross-tenant isolation: other owner gets 403 on every route
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.id}/external-systems`)
      .set('Cookie', otherOwnerCookie)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}/actions`)
      .set('Cookie', otherOwnerCookie)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}/audit`)
      .set('Cookie', otherOwnerCookie)
      .expect(403);
    await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${wsA.id}/external-systems/${created.system.id}/actions/bulk-toggle`,
      )
      .set('Cookie', otherOwnerCookie)
      .set(CSRF_HEADER)
      .send({ tierFilter: ActionRiskTier.Tier0Read, isEnabled: true })
      .expect(403);
  });
});
