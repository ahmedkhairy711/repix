import { PassThrough } from 'node:stream';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Logger, PARAMS_PROVIDER_TOKEN } from 'nestjs-pino';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { createPinoLoggerParams } from '../src/common/logging/pino-config.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { GOOGLE_OAUTH_CLIENT } from '../src/modules/auth/google/google-oauth.client.js';
import type {
  GoogleAuthorizationUrlParams,
  GoogleOAuthClient,
} from '../src/modules/auth/google/google-oauth.client.js';

function extractCookiePair(setCookieHeader: string | string[] | undefined, name: string): string {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : typeof setCookieHeader === 'string'
      ? [setCookieHeader]
      : [];
  const match = list.find((c) => c.startsWith(`${name}=`) && !c.startsWith(`${name}=;`));
  if (!match) {
    throw new Error(`Expected cookie ${name}`);
  }
  return match.split(';')[0]!;
}

describe('Structured Log Redaction (e2e - Google OAuth & Session)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const logChunks: string[] = [];

  const fakeGoogleClient: GoogleOAuthClient = {
    isConfigured: () => true,
    buildAuthorizationUrl: ({ state, codeChallenge }: GoogleAuthorizationUrlParams) =>
      `https://accounts.google.com/o/oauth2/v2/auth?state=${encodeURIComponent(state)}&code_challenge=${encodeURIComponent(codeChallenge)}`,
    exchangeCodeForIdentity: () =>
      Promise.resolve({
        providerAccountId: 'redact-google-sub',
        email: 'redact@repix.ai',
        emailVerified: true,
        fullName: 'Redaction Tester',
        avatarUrl: null,
      }),
  };

  beforeAll(async () => {
    const captureStream = new PassThrough();
    captureStream.on('data', (chunk: Buffer) => {
      logChunks.push(chunk.toString('utf8'));
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GOOGLE_OAUTH_CLIENT)
      .useValue(fakeGoogleClient)
      .overrideProvider(PARAMS_PROVIDER_TOKEN)
      .useValue(
        createPinoLoggerParams({
          level: 'debug',
          stream: captureStream,
        }),
      )
      .compile();

    app = moduleRef.createNestApplication({ bufferLogs: true });
    app.useLogger(app.get(Logger));
    configureApp(app, []);
    await app.init();

    prisma = app.get(PrismaService);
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

  it('never writes OAuth authorization codes, state tokens, cookies, or bearer headers to Pino output', async () => {
    const secretOAuthCode = '4/0AUltraSecretGoogleAuthCode998877';
    const secretBearerToken = 'SecretBearerToken!887766';

    const startRes = await request(app.getHttpServer())
      .get('/api/v1/auth/google/start?lang=en')
      .expect(302);

    const stateCookiePair = extractCookiePair(startRes.headers['set-cookie'], 'repix_oauth_state');
    const rawStateCookieVal = stateCookiePair.replace('repix_oauth_state=', '');
    const callbackState =
      new URL(String(startRes.headers.location)).searchParams.get('state') ?? '';
    expect(callbackState.length).toBeGreaterThan(20);

    const callbackRes = await request(app.getHttpServer())
      .get(
        `/api/v1/auth/google/callback?code=${encodeURIComponent(secretOAuthCode)}&state=${encodeURIComponent(callbackState)}`,
      )
      .set('Cookie', stateCookiePair)
      .expect(302);

    const sessionCookiePair = extractCookiePair(callbackRes.headers['set-cookie'], 'repix_session');
    const rawSessionToken = sessionCookiePair.replace('repix_session=', '');
    expect(rawSessionToken.length).toBeGreaterThan(20);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', sessionCookiePair)
      .set('Authorization', `Bearer ${secretBearerToken}`)
      .expect(200);

    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', sessionCookiePair)
      .set('X-Repix-Client', 'web')
      .send({ name: 'Redaction Workspace', defaultLanguage: 'en', timezone: 'Africa/Cairo' })
      .expect(201);
    const workspaceId = String(wsRes.body.id);

    const inviteRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set('Cookie', sessionCookiePair)
      .set('X-Repix-Client', 'web')
      .send({ email: 'staff@repix.ai', role: 'agent' })
      .expect(201);
    const inviteUrl = new URL(String(inviteRes.body.inviteUrl));
    const rawInviteToken = inviteUrl.searchParams.get('token') ?? '';
    expect(rawInviteToken.length).toBeGreaterThan(20);

    await request(app.getHttpServer())
      .get(
        `/api/v1/auth/google/start?lang=en&returnTo=${encodeURIComponent(`/invitations/accept?token=${rawInviteToken}`)}`,
      )
      .expect(302);

    const fullLogOutput = logChunks.join('');
    expect(fullLogOutput.length).toBeGreaterThan(0);
    expect(fullLogOutput).toContain('[REDACTED]');

    expect(fullLogOutput).not.toContain(secretOAuthCode);
    expect(fullLogOutput).not.toContain(encodeURIComponent(secretOAuthCode));
    expect(fullLogOutput).not.toContain(callbackState);
    expect(fullLogOutput).not.toContain(rawStateCookieVal);
    expect(fullLogOutput).not.toContain(rawSessionToken);
    expect(fullLogOutput).not.toContain(secretBearerToken);
    expect(fullLogOutput).not.toContain(rawInviteToken);
    expect(fullLogOutput).not.toContain(encodeURIComponent(rawInviteToken));
  });
});
