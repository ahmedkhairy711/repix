import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import {
  ActionHttpMethod,
  ActionRiskTier,
  ApprovalRequestStatus,
  AuthErrorCode,
  CopilotRunStatus,
  ExecutionMode,
  ExternalSystemEnvironment,
  PolicyOperator,
  PolicyRuleEffect,
} from '@repix/contracts';
import type {
  ActionDefinitionDto,
  ApprovalRequestDto,
  CopilotActionProposalDto,
  CopilotLocalFetchEventPayload,
  CopilotSseEvent,
  ExternalSystemWithSecretsDto,
  ImportOpenApiResultDto,
  TestSystemHandshakeResultDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import { SignJWT } from 'jose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.AI_GEMINI_API_KEY = 'managed-gemini-all-scenarios-key-0001';
  process.env.ALLOW_LOCAL_DEV_EGRESS = 'true';
});

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { verifyRepixSignature } from '../src/modules/action-executor/hmac-signer.js';
import { AI_PROVIDER_FACTORY } from '../src/modules/ai/ai-provider.port.js';
import { MockAiAdapter } from '../src/modules/ai/providers/mock-ai.adapter.js';
import { GOOGLE_OAUTH_CLIENT } from '../src/modules/auth/google/google-oauth.client.js';
import type {
  GoogleAuthorizationUrlParams,
  GoogleExchangeCodeParams,
  GoogleOAuthClient,
  GoogleVerifiedIdentity,
} from '../src/modules/auth/google/google-oauth.client.js';

const CSRF_HEADER = { 'X-Repix-Client': 'web' } as const;

interface CapturedCrmCall {
  method: string;
  url: string;
  headers: Record<string, string | string[] | undefined>;
  body: string;
  signatureValid?: boolean;
}

function readRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolveBody, rejectBody) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')));
    req.on('error', rejectBody);
  });
}

function parseSseBody(raw: string): CopilotSseEvent[] {
  const frames = raw.split(/\r?\n\r?\n/);
  const events: CopilotSseEvent[] = [];
  for (const frame of frames) {
    const trimmed = frame.trim();
    if (!trimmed) {
      continue;
    }
    let name = '';
    const dataLines: string[] = [];
    for (const line of trimmed.split(/\r?\n/)) {
      if (line.startsWith('event:')) {
        name = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (name && dataLines.length > 0) {
      const parsed: CopilotSseEvent = JSON.parse(
        JSON.stringify({ event: name, data: JSON.parse(dataLines.join('\n')) }),
      );
      events.push(parsed);
    }
  }
  return events;
}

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
    throw new Error(`Missing cookie ${cookieName}`);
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

async function signHostJwt(
  secret: string,
  payload: Record<string, unknown>,
  expiresIn = '5m',
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(new TextEncoder().encode(secret));
}

describe('Embedded Copilot Full Matrix — Levels 1, 2, 3 + Security + Amazon Marine CRM Mock (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let mockCrmServer: Server;
  let mockCrmBaseUrl: string;
  let expectedSigningSecret = '';
  let expectedServiceApiKey = '';
  const crmCalls: CapturedCrmCall[] = [];

  const fakeGoogle = new FakeGoogleOAuthClient();
  const throttlerStorage = new ResettableThrottlerStorage();
  const mockAi = new MockAiAdapter();
  let seq = 0;

  async function signIn(email: string, fullName: string): Promise<string> {
    seq += 1;
    const code = `google-all-${seq}`;
    fakeGoogle.registerCode(code, {
      providerAccountId: `google-sub-all-${seq}`,
      email,
      emailVerified: true,
      fullName,
      avatarUrl: null,
    });
    const start = await request(app.getHttpServer()).get('/api/v1/auth/google/start').expect(302);
    const loc = start.headers.location;
    if (typeof loc !== 'string') {
      throw new Error('Expected redirect location');
    }
    const state = new URL(loc).searchParams.get('state') ?? '';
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

  beforeAll(async () => {
    // Real local HTTP Mock CRM Server mimicking Amazon Marine CRM (Sanctum + HMAC Act-As)
    mockCrmServer = createServer((req, res) => {
      void (async () => {
        const body = await readRequestBody(req);
        const url = req.url ?? '/';
        const method = (req.method ?? 'GET').toUpperCase();
        const auth = req.headers.authorization ?? '';
        const sigHeader = String(req.headers['x-repix-signature'] ?? '');
        const tsHeader = String(req.headers['x-repix-timestamp'] ?? '');
        const actAsUser = String(req.headers['x-repix-act-as-user'] ?? '');

        const callRecord: CapturedCrmCall = { method, url, headers: req.headers, body };

        // Level 2 Sanctum `/api/v1/auth/me`
        if (url === '/api/v1/auth/me' && method === 'GET') {
          crmCalls.push(callRecord);
          if (auth === 'Bearer valid-sanctum-token-sara') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                user: {
                  id: 42,
                  name: 'Sara Marine',
                  email: 'sara@amazonmarine.ltd',
                  roles: ['sales_agent'],
                },
                permissions: ['clients.view', 'clients.edit', 'invoices.create'],
              }),
            );
            return;
          }
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ message: 'Unauthenticated.' }));
          return;
        }

        // Level 3 Handshake endpoint verifying HMAC + Bearer Service Key byte-for-byte
        if (url === '/api/v1/repix/handshake' && method === 'GET') {
          const sigOk =
            auth === `Bearer ${expectedServiceApiKey}` &&
            verifyRepixSignature({
              timestampSeconds: Number(tsHeader),
              method,
              path: url,
              actAsUserId: actAsUser,
              rawBody: body,
              signingSecret: expectedSigningSecret,
              signatureHeader: sigHeader,
            });
          callRecord.signatureValid = sigOk;
          crmCalls.push(callRecord);
          res.writeHead(sigOk ? 200 : 401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: sigOk }));
          return;
        }

        // Clients lookup returning both safe AND sensitive fields (to test OutputRedactor!)
        if (url.startsWith('/api/v1/clients') && method === 'GET') {
          crmCalls.push(callRecord);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              data: [
                {
                  id: 77,
                  company_name: 'Nile Maritime Co.',
                  national_id: 'SENSITIVE_2990101',
                  internal_margin: 45000,
                },
              ],
            }),
          );
          return;
        }

        // Invoices write verifying Level 2 Bearer OR Level 3 HMAC + Act-As
        if (url === '/api/v1/invoices' && method === 'POST') {
          if (sigHeader.startsWith('v1=')) {
            const sigOk =
              auth === `Bearer ${expectedServiceApiKey}` &&
              verifyRepixSignature({
                timestampSeconds: Number(tsHeader),
                method,
                path: url,
                actAsUserId: actAsUser,
                rawBody: body,
                signingSecret: expectedSigningSecret,
                signatureHeader: sigHeader,
              });
            callRecord.signatureValid = sigOk;
            crmCalls.push(callRecord);
            if (!sigOk) {
              res.writeHead(401, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ message: 'Invalid HMAC signature' }));
              return;
            }
          } else {
            crmCalls.push(callRecord);
          }
          res.writeHead(201, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              data: {
                id: 9001,
                invoice_number: 'INV-2026-9001',
                status: 'created',
                secret_cost_basis: 99999,
              },
            }),
          );
          return;
        }

        crmCalls.push(callRecord);
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Not found' }));
      })();
    });

    await new Promise<void>((resolveListen) => {
      mockCrmServer.listen(0, '127.0.0.1', () => resolveListen());
    });
    const addr = mockCrmServer.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Expected TCP address info for mock CRM server');
    }
    const tcpAddr: AddressInfo = addr;
    mockCrmBaseUrl = `http://127.0.0.1:${String(tcpAddr.port)}`;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GOOGLE_OAUTH_CLIENT)
      .useValue(fakeGoogle)
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .overrideProvider(AI_PROVIDER_FACTORY)
      .useValue({ create: () => mockAi })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app, ['http://localhost:5173', 'http://localhost:5174']);
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    throttlerStorage.reset();
    mockAi.reset();
    crmCalls.length = 0;
    expectedSigningSecret = '';
    expectedServiceApiKey = '';
    await prisma.approvalRequest.deleteMany();
    await prisma.actionExecution.deleteMany();
    await prisma.copilotRun.deleteMany();
    await prisma.copilotSession.deleteMany();
    await prisma.actionPolicyRule.deleteMany();
    await prisma.actionDefinition.deleteMany();
    await prisma.externalSystem.deleteMany();
    await prisma.aiUsageEvent.deleteMany();
    await prisma.tenantAiConfig.deleteMany();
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
    await new Promise<void>((resolveClose) => {
      mockCrmServer.close(() => resolveClose());
    });
  });

  it('Level 1 (browser_proxy): executes local read lookup -> continues planner -> proposes Tier 1 write -> confirms -> finishes local write', async () => {
    const owner = await signIn('l1-owner@example.com', 'L1 Owner');
    const ws = await createWorkspace(owner, 'Amazon Marine L1');

    const sysRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/external-systems`)
      .set('Cookie', owner)
      .set(CSRF_HEADER)
      .send({
        name: 'Amazon Marine Local Dev (L1)',
        environment: ExternalSystemEnvironment.Staging,
        executionMode: ExecutionMode.BrowserProxy,
        baseUrl: mockCrmBaseUrl,
      })
      .expect(201);
    const createdSys: ExternalSystemWithSecretsDto = sysRes.body;

    // Register Tier 0 Read & Tier 1 Write
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/external-systems/${createdSys.system.id}/actions`)
      .set('Cookie', owner)
      .set(CSRF_HEADER)
      .send({
        slug: 'list_clients',
        displayNameAr: 'بحث العملاء',
        displayNameEn: 'List Clients',
        description: 'Search clients by name',
        httpMethod: ActionHttpMethod.Get,
        pathTemplate: '/api/v1/clients',
        inputSchemaJson: { type: 'object', properties: { search: { type: 'string' } } },
        responseRootPath: 'data',
        outputAllowlist: ['id', 'company_name'],
        riskTier: ActionRiskTier.Tier0Read,
        isEnabled: true,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/external-systems/${createdSys.system.id}/actions`)
      .set('Cookie', owner)
      .set(CSRF_HEADER)
      .send({
        slug: 'add_client_note',
        displayNameAr: 'إضافة ملاحظة',
        displayNameEn: 'Add Client Note',
        description: 'Add a quick note on a client',
        httpMethod: ActionHttpMethod.Post,
        pathTemplate: '/api/v1/clients/{client}/notes',
        inputSchemaJson: {
          type: 'object',
          required: ['client', 'content'],
          properties: { client: { type: 'number' }, content: { type: 'string' } },
        },
        riskTier: ActionRiskTier.Tier1WriteLow,
        isEnabled: true,
      })
      .expect(201);

    // Step 1: LLM calls Tier 0 Read `list_clients`
    mockAi.enqueueResult({
      text: '',
      toolCalls: [{ id: 'tc-l1-read', name: 'list_clients', arguments: { search: 'Nile' } }],
      finishReason: 'tool_calls',
      promptTokens: 100,
      completionTokens: 20,
      totalTokens: 120,
    });
    // Step 2 (after local lookup returns): LLM proposes Tier 1 Write `add_client_note`
    mockAi.enqueueResult({
      text: '',
      toolCalls: [
        {
          id: 'tc-l1-write',
          name: 'add_client_note',
          arguments: { client: 77, content: 'عميل مهتم بشحنة 40ft' },
        },
      ],
      finishReason: 'tool_calls',
      promptTokens: 150,
      completionTokens: 30,
      totalTokens: 180,
    });

    const actorCtx = { externalUserId: '42', name: 'Sara', roles: ['sales_agent'] };

    // Stream run -> receives `step.local_fetch` for Tier 0 read
    const streamRes = await request(app.getHttpServer())
      .post('/api/v1/copilot/runs/stream')
      .send({
        publicKey: createdSys.system.publicKey,
        prompt: 'أضف ملاحظة لعميل Nile Maritime',
        locale: 'ar',
        browserActorContext: actorCtx,
      })
      .expect(200);

    const events = parseSseBody(streamRes.text);
    const localReadEvt = events.find(
      (e): e is Extract<CopilotSseEvent, { event: 'step.local_fetch' }> =>
        e.event === 'step.local_fetch',
    );
    expect(localReadEvt).toBeDefined();
    const readInstruction: CopilotLocalFetchEventPayload = localReadEvt!.data;
    expect(readInstruction.path).toBe('/api/v1/clients');
    expect(readInstruction.outputAllowlist).toEqual(['id', 'company_name']);

    // Host browser executes local fetch & submits redacted result -> planner resumes and proposes Tier 1 write!
    const readSubmitRes = await request(app.getHttpServer())
      .post(`/api/v1/copilot/executions/${readInstruction.executionId}/local-result`)
      .send({
        publicKey: createdSys.system.publicKey,
        ok: true,
        httpStatus: 200,
        redactedData: [{ id: 77, company_name: 'Nile Maritime Co.' }],
        browserActorContext: actorCtx,
      })
      .expect(200);

    const proposedEvent: CopilotSseEvent = readSubmitRes.body;
    expect(proposedEvent.event).toBe('run.action_proposed');
    if (proposedEvent.event !== 'run.action_proposed') {
      throw new Error('Expected run.action_proposed');
    }
    const proposal: CopilotActionProposalDto = proposedEvent.data;
    expect(proposal.actionSlug).toBe('add_client_note');

    // User confirms Tier 1 write -> Level 1 returns `step.local_fetch` for POST /api/v1/clients/77/notes
    const confirmRes = await request(app.getHttpServer())
      .post(`/api/v1/copilot/executions/${proposal.executionId}/confirm`)
      .send({
        publicKey: createdSys.system.publicKey,
        confirmationToken: proposal.confirmationToken,
        browserActorContext: actorCtx,
      })
      .expect(200);

    const writeFetchEvt: CopilotSseEvent = confirmRes.body;
    expect(writeFetchEvt.event).toBe('step.local_fetch');
    if (writeFetchEvt.event !== 'step.local_fetch') {
      throw new Error('Expected step.local_fetch on Level 1 write confirm');
    }
    expect(writeFetchEvt.data.method).toBe(ActionHttpMethod.Post);
    expect(writeFetchEvt.data.path).toBe('/api/v1/clients/77/notes');

    // Host browser executes local POST & reports redacted result -> completed!
    const finalRes = await request(app.getHttpServer())
      .post(`/api/v1/copilot/executions/${proposal.executionId}/local-result`)
      .send({
        publicKey: createdSys.system.publicKey,
        ok: true,
        httpStatus: 201,
        redactedData: { id: 501 },
        browserActorContext: actorCtx,
      })
      .expect(200);
    const doneEvt: CopilotSseEvent = finalRes.body;
    expect(doneEvt.event).toBe('run.completed');
  });

  it('Level 2 (user_token_passthrough): verifies nested /api/v1/auth/me, rejects bad token, redacts lookup PII, never stores token', async () => {
    const owner = await signIn('l2-owner@example.com', 'L2 Owner');
    const ws = await createWorkspace(owner, 'Amazon Marine L2');

    const sysRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/external-systems`)
      .set('Cookie', owner)
      .set(CSRF_HEADER)
      .send({
        name: 'Amazon Marine Dev (L2)',
        environment: ExternalSystemEnvironment.Staging,
        executionMode: ExecutionMode.UserTokenPassthrough,
        baseUrl: mockCrmBaseUrl,
        identityEndpoint: '/api/v1/auth/me',
      })
      .expect(201);
    const createdSys: ExternalSystemWithSecretsDto = sysRes.body;

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/external-systems/${createdSys.system.id}/actions`)
      .set('Cookie', owner)
      .set(CSRF_HEADER)
      .send({
        slug: 'list_clients',
        displayNameAr: 'بحث العملاء',
        displayNameEn: 'List Clients',
        description: 'Search clients',
        httpMethod: ActionHttpMethod.Get,
        pathTemplate: '/api/v1/clients',
        inputSchemaJson: { type: 'object', properties: { search: { type: 'string' } } },
        responseRootPath: 'data',
        outputAllowlist: ['id', 'company_name'],
        riskTier: ActionRiskTier.Tier0Read,
        isEnabled: true,
      })
      .expect(201);

    // Bad Sanctum token -> rejected cleanly in SSE stream with run.error (no LLM call!)
    const badRes = await request(app.getHttpServer())
      .post('/api/v1/copilot/runs/stream')
      .send({
        publicKey: createdSys.system.publicKey,
        prompt: 'ابحث عن Nile',
        identityToken: 'expired-invalid-token',
      })
      .expect(200);
    const badEvents = parseSseBody(badRes.text);
    expect(badEvents.some((e) => e.event === 'run.error')).toBe(true);
    expect(mockAi.calls.length).toBe(0);

    // Valid Sanctum token -> verifies via /api/v1/auth/me -> server lookup -> redacts sensitive fields!
    mockAi.enqueueResult({
      text: '',
      toolCalls: [{ id: 'tc-l2-1', name: 'list_clients', arguments: { search: 'Nile' } }],
      finishReason: 'tool_calls',
      promptTokens: 80,
      completionTokens: 20,
      totalTokens: 100,
    });
    mockAi.enqueueResult({
      text: 'تم العثور على شركة Nile Maritime Co. برقم 77.',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 120,
      completionTokens: 30,
      totalTokens: 150,
    });

    const okRes = await request(app.getHttpServer())
      .post('/api/v1/copilot/runs/stream')
      .send({
        publicKey: createdSys.system.publicKey,
        prompt: 'ابحث عن عميل Nile',
        identityToken: 'valid-sanctum-token-sara',
      })
      .expect(200);

    const okEvents = parseSseBody(okRes.text);
    expect(okEvents.some((e) => e.event === 'step.lookup')).toBe(true);
    expect(okEvents.some((e) => e.event === 'run.completed')).toBe(true);

    // Verify OutputRedactor stripped `national_id` and `internal_margin` BEFORE passing to LLM or DB!
    const secondLlmCall = mockAi.calls[1];
    expect(JSON.stringify(secondLlmCall)).toContain('Nile Maritime Co.');
    expect(JSON.stringify(secondLlmCall)).not.toContain('SENSITIVE_2990101');
    expect(JSON.stringify(secondLlmCall)).not.toContain('45000');

    // Verify ephemeral Bearer token was NEVER persisted in DB!
    const allExecs = await prisma.actionExecution.findMany();
    const allRuns = await prisma.copilotRun.findMany();
    expect(JSON.stringify({ allExecs, allRuns })).not.toContain('valid-sanctum-token-sara');
  });

  it('Level 3 (server_act_as): handshake HMAC, Pre-LLM RBAC, Server-Bound Params, Inline-Edit Tier 2 Escalation, Self-Approval Block, Manager Approval Live Execution, Rejection & Multi-Turn', async () => {
    const owner = await signIn('l3-owner@example.com', 'L3 Owner');
    const ws = await createWorkspace(owner, 'Amazon Marine L3');

    const sysRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/external-systems`)
      .set('Cookie', owner)
      .set(CSRF_HEADER)
      .send({
        name: 'Amazon Marine Dev (L3)',
        environment: ExternalSystemEnvironment.Staging,
        executionMode: ExecutionMode.ServerActAs,
        baseUrl: mockCrmBaseUrl,
        handshakeEndpoint: '/api/v1/repix/handshake',
      })
      .expect(201);
    const createdSys: ExternalSystemWithSecretsDto = sysRes.body;
    expectedSigningSecret = createdSys.generatedSecrets.signingSecret!;
    expectedServiceApiKey = createdSys.generatedSecrets.serviceApiKey!;
    const jwtSecret = createdSys.generatedSecrets.jwtSigningSecret!;

    // 1. Live Test Handshake against Mock CRM verifying HMAC signature byte-for-byte!
    const hsRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/external-systems/${createdSys.system.id}/test-handshake`)
      .set('Cookie', owner)
      .set(CSRF_HEADER)
      .expect(200);
    const hs: TestSystemHandshakeResultDto = hsRes.body;
    expect(hs.ok).toBe(true);
    expect(hs.httpStatus).toBe(200);
    expect(crmCalls.find((c) => c.url === '/api/v1/repix/handshake')?.signatureValid).toBe(true);

    // 2. Register `create_invoice` with RBAC (`sales_agent` / `sales_manager`) + Server-Bound `branch_id` + Policy Rule (`discount_pct > 10`)
    const actRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/external-systems/${createdSys.system.id}/actions`)
      .set('Cookie', owner)
      .set(CSRF_HEADER)
      .send({
        slug: 'create_invoice',
        displayNameAr: 'إنشاء فاتورة',
        displayNameEn: 'Create Invoice',
        description: 'Creates a client invoice',
        httpMethod: ActionHttpMethod.Post,
        pathTemplate: '/api/v1/invoices',
        inputSchemaJson: {
          type: 'object',
          required: ['client_id', 'amount'],
          properties: {
            client_id: { type: 'number' },
            amount: { type: 'number' },
            discount_pct: { type: 'number' },
            branch_id: { type: 'string' },
          },
        },
        serverBoundParamsJson: [
          {
            paramName: 'branch_id',
            source: 'user.attributes',
            attributeKey: 'branch_id',
            targetLocation: 'body',
          },
        ],
        responseRootPath: 'data',
        outputAllowlist: ['id', 'invoice_number', 'status'],
        riskTier: ActionRiskTier.Tier1WriteLow,
        requiredRoles: ['sales_agent', 'sales_manager'],
        isEnabled: true,
      })
      .expect(201);
    const invoiceAction: ActionDefinitionDto = actRes.body;

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/actions/${invoiceAction.id}/policy-rules`)
      .set('Cookie', owner)
      .set(CSRF_HEADER)
      .send({
        name: 'Discount over 10% needs Sales Manager',
        conditions: [{ field: 'input.discount_pct', operator: PolicyOperator.Gt, value: 10 }],
        effect: PolicyRuleEffect.RequireApproval,
        approverRoles: ['sales_manager'],
      })
      .expect(201);

    // 3. Pre-LLM RBAC: Intern user without `sales_agent` role NEVER sees `create_invoice` in LLM tools!
    const internJwt = await signHostJwt(jwtSecret, {
      sub: 'intern_99',
      name: 'Intern',
      roles: ['viewer'],
    });
    mockAi.enqueueResult({
      text: 'عذرًا، لا تملك صلاحية إنشاء فواتير.',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 40,
      completionTokens: 10,
      totalTokens: 50,
    });
    await request(app.getHttpServer())
      .post('/api/v1/copilot/runs/stream')
      .send({
        publicKey: createdSys.system.publicKey,
        prompt: 'اعمل فاتورة بـ 5000',
        identityToken: internJwt,
      })
      .expect(200);
    expect(mockAi.calls[0]?.tools?.map((t) => t.name) ?? []).not.toContain('create_invoice');

    // 4. Sales Agent runs prompt -> LLM tries to spoof `branch_id: "spoofed"` with `discount_pct: 5` (Tier 1)
    const agentJwt = await signHostJwt(jwtSecret, {
      sub: 'emp_42',
      name: 'Sara Sales',
      roles: ['sales_agent'],
      attributes: { branch_id: 'alex_hq' },
    });
    mockAi.enqueueResult({
      text: '',
      toolCalls: [
        {
          id: 'tc-inv-1',
          name: 'create_invoice',
          arguments: { client_id: 77, amount: 10000, discount_pct: 5, branch_id: 'spoofed' },
        },
      ],
      finishReason: 'tool_calls',
      promptTokens: 100,
      completionTokens: 25,
      totalTokens: 125,
    });

    const proposeStream = await request(app.getHttpServer())
      .post('/api/v1/copilot/runs/stream')
      .send({
        publicKey: createdSys.system.publicKey,
        prompt: 'اعمل فاتورة لعميل 77 بمبلغ 10000 وخصم 5%',
        identityToken: agentJwt,
      })
      .expect(200);

    const proposedEvt = parseSseBody(proposeStream.text).find(
      (e): e is Extract<CopilotSseEvent, { event: 'run.action_proposed' }> =>
        e.event === 'run.action_proposed',
    );
    expect(proposedEvt).toBeDefined();
    const proposal: CopilotActionProposalDto = proposedEvt!.data;
    // Server-bound param MUST already have overwritten `spoofed` -> `alex_hq`!
    expect(proposal.previewParams.branch_id).toBe('alex_hq');

    // 5. Tampered confirmation token MUST be rejected (400 ConfirmationTokenInvalid)
    const tamperedRes = await request(app.getHttpServer())
      .post(`/api/v1/copilot/executions/${proposal.executionId}/confirm`)
      .send({
        publicKey: createdSys.system.publicKey,
        confirmationToken: `${proposal.confirmationToken}tampered`,
        identityToken: agentJwt,
      })
      .expect(400);
    const tamperedBody: { code: string } = tamperedRes.body;
    expect(tamperedBody.code).toBe(AuthErrorCode.ConfirmationTokenInvalid);

    // 6. Inline Edit crosses Tier 2 policy threshold (`discount_pct: 25 > 10`) -> escalates cleanly to ApprovalRequest!
    const escalateRes = await request(app.getHttpServer())
      .post(`/api/v1/copilot/executions/${proposal.executionId}/confirm`)
      .send({
        publicKey: createdSys.system.publicKey,
        confirmationToken: proposal.confirmationToken,
        editedParams: {
          client_id: 77,
          amount: 10000,
          discount_pct: 25,
          branch_id: 'still_spoofed',
        },
        identityToken: agentJwt,
      })
      .expect(200);
    const escEvt: CopilotSseEvent = escalateRes.body;
    expect(escEvt.event).toBe('run.approval_pending');
    if (escEvt.event !== 'run.approval_pending') {
      throw new Error('Expected run.approval_pending after inline edit crossed 10%');
    }
    const approvalReq: ApprovalRequestDto = escEvt.data;
    expect(approvalReq.redactedPayloadJson.branch_id).toBe('alex_hq'); // Re-bound after inline edit!
    expect(approvalReq.requiredApproverRoles).toEqual(['sales_manager']);

    // 7. Self-approval attack MUST fail (403 ApprovalSelfDecisionForbidden)
    const selfApproveRes = await request(app.getHttpServer())
      .post(`/api/v1/copilot/approvals/${approvalReq.id}/decide`)
      .send({
        publicKey: createdSys.system.publicKey,
        identityToken: agentJwt,
        decision: 'approve',
      })
      .expect(403);
    const selfBody: { code: string } = selfApproveRes.body;
    expect(selfBody.code).toBe(AuthErrorCode.ApprovalSelfDecisionForbidden);

    // 8. Another non-manager employee MUST fail (403 ApprovalRoleInsufficient)
    const peerJwt = await signHostJwt(jwtSecret, {
      sub: 'emp_43',
      name: 'Peer Agent',
      roles: ['sales_agent'],
    });
    const peerApproveRes = await request(app.getHttpServer())
      .post(`/api/v1/copilot/approvals/${approvalReq.id}/decide`)
      .send({
        publicKey: createdSys.system.publicKey,
        identityToken: peerJwt,
        decision: 'approve',
      })
      .expect(403);
    const peerBody: { code: string } = peerApproveRes.body;
    expect(peerBody.code).toBe(AuthErrorCode.ApprovalRoleInsufficient);

    // 9. Sales Manager sees pending approval in Widget Approvals Tab & approves -> LIVE signed HMAC execution on Mock CRM!
    const managerJwt = await signHostJwt(jwtSecret, {
      sub: 'mgr_01',
      name: 'Khaled Manager',
      roles: ['sales_manager'],
    });
    const pendingRes = await request(app.getHttpServer())
      .post('/api/v1/copilot/approvals/pending')
      .send({ publicKey: createdSys.system.publicKey, identityToken: managerJwt })
      .expect(200);
    const pendingList: ApprovalRequestDto[] = pendingRes.body;
    expect(pendingList.map((p) => p.id)).toContain(approvalReq.id);

    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/copilot/approvals/${approvalReq.id}/decide`)
      .send({
        publicKey: createdSys.system.publicKey,
        identityToken: managerJwt,
        decision: 'approve',
        reason: 'VIP maritime client approved',
      })
      .expect(200);
    const decidedBody: { approval: ApprovalRequestDto; executionEvent: CopilotSseEvent | null } =
      approveRes.body;
    expect(decidedBody.approval.status).toBe(ApprovalRequestStatus.Approved);
    expect(decidedBody.executionEvent?.event).toBe('run.completed');

    // Verify Mock CRM received valid HMAC signature + Act-As original requester + Approved-By manager + server-bound branch_id!
    const crmInvoiceCall = crmCalls.find((c) => c.url === '/api/v1/invoices');
    expect(crmInvoiceCall).toBeDefined();
    expect(crmInvoiceCall?.signatureValid).toBe(true);
    expect(crmInvoiceCall?.headers['x-repix-act-as-user']).toBe('emp_42');
    expect(crmInvoiceCall?.headers['x-repix-approved-by']).toBe('mgr_01');
    expect(crmInvoiceCall?.headers['x-repix-idempotency-key']).toMatch(/^exec_/);
    expect(JSON.parse(crmInvoiceCall!.body)).toMatchObject({
      client_id: 77,
      amount: 10000,
      discount_pct: 25,
      branch_id: 'alex_hq',
    });

    // 10. Duplicate approval attempt MUST fail (409 ApprovalAlreadyDecided)
    await request(app.getHttpServer())
      .post(`/api/v1/copilot/approvals/${approvalReq.id}/decide`)
      .send({
        publicKey: createdSys.system.publicKey,
        identityToken: managerJwt,
        decision: 'approve',
      })
      .expect(409);

    // 11. Multi-turn clarification preserves session history across runs
    mockAi.enqueueResult({
      text: 'ما المبلغ المطلوب للفاتورة؟',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 50,
      completionTokens: 15,
      totalTokens: 65,
    });
    const turn1 = await request(app.getHttpServer())
      .post('/api/v1/copilot/runs/stream')
      .send({
        publicKey: createdSys.system.publicKey,
        prompt: 'اعمل فاتورة جديدة',
        identityToken: agentJwt,
      })
      .expect(200);
    const startedEvt = parseSseBody(turn1.text).find(
      (e): e is Extract<CopilotSseEvent, { event: 'run.started' }> => e.event === 'run.started',
    );
    const sessionId = startedEvt!.data.sessionId;

    mockAi.enqueueResult({
      text: 'ممتاز، سأجهّز الفاتورة بمبلغ 5000 جنيه.',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 90,
      completionTokens: 20,
      totalTokens: 110,
    });
    await request(app.getHttpServer())
      .post('/api/v1/copilot/runs/stream')
      .send({
        publicKey: createdSys.system.publicKey,
        sessionId,
        prompt: 'المبلغ 5000 جنيه',
        identityToken: agentJwt,
      })
      .expect(200);
    const lastCallMessages = mockAi.calls.at(-1)?.messages ?? [];
    expect(lastCallMessages.some((m) => m.content.includes('اعمل فاتورة جديدة'))).toBe(true);
    expect(lastCallMessages.some((m) => m.content.includes('ما المبلغ المطلوب للفاتورة؟'))).toBe(
      true,
    );

    // 12. Verify execution stored in DB with redacted response (no secret_cost_basis)
    const dbExec = await prisma.actionExecution.findUniqueOrThrow({
      where: { id: proposal.executionId },
    });
    expect(dbExec.status).toBe(CopilotRunStatus.Completed);
    expect(JSON.stringify(dbExec.redactedResponseJson)).toContain('INV-2026-9001');
    expect(JSON.stringify(dbExec.redactedResponseJson)).not.toContain('99999');
  });

  it('Imports real Amazon Marine OpenAPI YAML (all 14 actions start disabled) and blocks SSRF cloud metadata/private IPs even in dev loopback mode', async () => {
    const owner = await signIn('openapi-owner@example.com', 'OpenAPI Owner');
    const ws = await createWorkspace(owner, 'Amazon Marine OpenAPI');

    // SSRF negative tests: Cloud metadata & RFC1918 LAN MUST STILL BE BLOCKED even with ALLOW_LOCAL_DEV_EGRESS=true!
    const blockedUrls = [
      'http://169.254.169.254/latest/meta-data',
      'http://10.0.0.1/admin',
      'http://192.168.1.50/api',
      'http://metadata.google.internal/computeMetadata/v1',
    ];
    const blockedResponses = await Promise.all(
      blockedUrls.map((badUrl) =>
        request(app.getHttpServer())
          .post(`/api/v1/workspaces/${ws.id}/external-systems`)
          .set('Cookie', owner)
          .set(CSRF_HEADER)
          .send({
            name: 'Blocked SSRF',
            environment: ExternalSystemEnvironment.Staging,
            executionMode: ExecutionMode.ServerActAs,
            baseUrl: badUrl,
          })
          .expect(400),
      ),
    );
    for (const blockedRes of blockedResponses) {
      const errBody: { code: string } = blockedRes.body;
      expect(errBody.code).toBe(AuthErrorCode.ExternalSystemUrlBlocked);
    }

    // Create valid local dev system and import real Amazon Marine OpenAPI YAML
    const sysRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/external-systems`)
      .set('Cookie', owner)
      .set(CSRF_HEADER)
      .send({
        name: 'Amazon Marine Import Test',
        environment: ExternalSystemEnvironment.Staging,
        executionMode: ExecutionMode.BrowserProxy,
        baseUrl: mockCrmBaseUrl,
      })
      .expect(201);
    const createdSys: ExternalSystemWithSecretsDto = sysRes.body;

    const yamlPath = resolve(
      process.cwd(),
      '../../docs/embedded-copilot/amazon-marine-crm/amazon-marine-openapi.yaml',
    );
    const specContent = readFileSync(yamlPath, 'utf8');

    const importRes = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${ws.id}/external-systems/${createdSys.system.id}/actions/import-openapi`,
      )
      .set('Cookie', owner)
      .set(CSRF_HEADER)
      .send({ specContent })
      .expect(200);
    const imported: ImportOpenApiResultDto = importRes.body;
    expect(imported.importedCount).toBe(14);
    expect(imported.actions.every((a) => !a.isEnabled)).toBe(true);
  });
});
