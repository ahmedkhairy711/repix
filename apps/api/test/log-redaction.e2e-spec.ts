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
import { LogOutboxMailSender } from '../src/common/mail/log-outbox-mail.sender.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';

const CSRF_HEADER = { 'X-Repix-Client': 'web' } as const;

describe('Structured Log Redaction (e2e - FR-002)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let mailSender: LogOutboxMailSender;
  const logChunks: string[] = [];

  beforeAll(async () => {
    const captureStream = new PassThrough();
    captureStream.on('data', (chunk: Buffer) => {
      logChunks.push(chunk.toString('utf8'));
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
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
    mailSender = app.get(LogOutboxMailSender);

    await prisma.auditLog.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tenantMember.deleteMany();
    await prisma.tenant.deleteMany();
    await prisma.user.deleteMany();
    mailSender.clearOutbox();
  });

  afterAll(async () => {
    await app.close();
  });

  it('never writes raw passwords, session cookies, authorization headers, or reset tokens to Pino output', async () => {
    const initialSecretPassword = 'UltraSecretPassword!994422';
    const updatedSecretPassword = 'BrandNewSecretPassword!551100';
    const secretBearerToken = 'SecretBearerToken!887766';

    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .set(CSRF_HEADER)
      .send({
        fullName: 'Redaction Tester',
        email: 'redact@repix.ai',
        password: initialSecretPassword,
        workspace: { name: 'Redaction Clinic' },
      })
      .expect(201);

    const setCookieHeader = regRes.headers['set-cookie'];
    const rawCookieHeader = Array.isArray(setCookieHeader)
      ? setCookieHeader[0]!
      : String(setCookieHeader);
    const cookiePair = rawCookieHeader.split(';')[0]!;
    const rawSessionToken = cookiePair.replace('repix_session=', '');
    expect(rawSessionToken.length).toBeGreaterThan(20);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookiePair)
      .set('Authorization', `Bearer ${secretBearerToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .set(CSRF_HEADER)
      .send({ email: 'redact@repix.ai' })
      .expect(202);

    const resetDispatch = mailSender.getLatestForEmail('redact@repix.ai');
    expect(resetDispatch).toBeDefined();
    const rawResetToken = resetDispatch!.rawToken;
    expect(rawResetToken.length).toBeGreaterThan(20);

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .set(CSRF_HEADER)
      .send({
        token: rawResetToken,
        newPassword: updatedSecretPassword,
      })
      .expect(200);

    const fullLogOutput = logChunks.join('');
    expect(fullLogOutput.length).toBeGreaterThan(0);
    expect(fullLogOutput).toContain('[REDACTED]');

    expect(fullLogOutput).not.toContain(initialSecretPassword);
    expect(fullLogOutput).not.toContain(updatedSecretPassword);
    expect(fullLogOutput).not.toContain(rawSessionToken);
    expect(fullLogOutput).not.toContain(secretBearerToken);
    expect(fullLogOutput).not.toContain(rawResetToken);
  });
});
