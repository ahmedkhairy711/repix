import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { AuthErrorCode } from '@repix/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { hashOpaqueToken } from '../src/common/crypto/crypto.util.js';
import { LogOutboxMailSender } from '../src/common/mail/log-outbox-mail.sender.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { AuditAction } from '../src/modules/audit/audit.service.js';

const CSRF_HEADER = { 'X-Repix-Client': 'web' } as const;

function extractSessionCookie(setCookieHeader: string | string[] | undefined): string {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : typeof setCookieHeader === 'string'
      ? [setCookieHeader]
      : [];
  const match = list.find((cookie) => cookie.startsWith('repix_session='));
  if (!match) {
    throw new Error('Expected Set-Cookie header containing repix_session');
  }
  const pair = match.split(';')[0];
  if (!pair) {
    throw new Error('Malformed Set-Cookie header');
  }
  return pair;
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

describe('Auth & Workspace Isolation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let mailSender: LogOutboxMailSender;
  const throttlerStorage = new ResettableThrottlerStorage();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app, ['http://localhost:5173'], { enableOpenApi: true });
    await app.listen(0);

    prisma = app.get(PrismaService);
    mailSender = app.get(LogOutboxMailSender);
  });

  beforeEach(async () => {
    throttlerStorage.reset();
    mailSender.clearOutbox();
    await prisma.auditLog.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tenantMember.deleteMany();
    await prisma.tenant.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('US1: Registration & Initial Workspace Creation', () => {
    it('atomically creates User, Tenant, Owner membership, and HttpOnly session with normalized email', async () => {
      const registerRes = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'Ahmed Khairy',
          email: '  AHMED@NoorClinic.com  ',
          password: 'correct-horse-battery',
          preferredLanguage: 'ar',
          workspace: {
            name: 'Noor Clinic',
            slug: 'noor-clinic',
            defaultLanguage: 'ar',
          },
        })
        .expect(201);

      const rawSetCookie = registerRes.headers['set-cookie'];
      const cookieHeaderText = Array.isArray(rawSetCookie)
        ? rawSetCookie.join(';')
        : String(rawSetCookie);
      expect(cookieHeaderText).toContain('HttpOnly');
      expect(cookieHeaderText).toContain('SameSite=Lax');
      expect(cookieHeaderText).toContain('Path=/api');

      const sessionCookie = extractSessionCookie(rawSetCookie);

      expect(registerRes.body).toMatchObject({
        user: {
          email: 'ahmed@noorclinic.com',
          fullName: 'Ahmed Khairy',
          preferredLanguage: 'ar',
        },
        activeWorkspace: {
          name: 'Noor Clinic',
          slug: 'noor-clinic',
          defaultLanguage: 'ar',
          timezone: 'Africa/Cairo',
          role: 'owner',
        },
      });
      expect(registerRes.body.workspaces).toHaveLength(1);

      const meRes = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', sessionCookie)
        .expect(200);

      expect(meRes.body).toEqual(registerRes.body);
    });

    it('rejects duplicate email case-insensitively with 409 EMAIL_ALREADY_REGISTERED', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'First Owner',
          email: 'owner@clinic.com',
          password: 'correct-horse-battery',
        })
        .expect(201);

      const duplicateRes = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'Second Owner',
          email: 'OWNER@Clinic.com',
          password: 'another-strong-password',
        })
        .expect(409);

      expect(duplicateRes.body).toMatchObject({
        code: AuthErrorCode.EmailAlreadyRegistered,
      });
    });

    it('rejects duplicate workspace slug with 409 WORKSPACE_SLUG_TAKEN and rolls back user creation', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'Owner One',
          email: 'one@clinic.com',
          password: 'correct-horse-battery',
          workspace: {
            name: 'Noor Clinic',
            slug: 'noor-clinic',
          },
        })
        .expect(201);

      const conflictRes = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'Owner Two',
          email: 'two@clinic.com',
          password: 'correct-horse-battery',
          workspace: {
            name: 'Another Noor Clinic',
            slug: 'noor-clinic',
          },
        })
        .expect(409);

      expect(conflictRes.body).toMatchObject({
        code: AuthErrorCode.WorkspaceSlugTaken,
      });

      const orphanUser = await prisma.user.findUnique({
        where: { email: 'two@clinic.com' },
      });
      expect(orphanUser).toBeNull();
    });

    it('supports account-only registration followed by POST /api/v1/workspaces onboarding', async () => {
      const registerRes = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'Sara Hassan',
          email: 'sara@store.eg',
          password: 'correct-horse-battery',
          preferredLanguage: 'en',
        })
        .expect(201);

      expect(registerRes.body.activeWorkspace).toBeNull();
      expect(registerRes.body.workspaces).toEqual([]);

      const sessionCookie = extractSessionCookie(registerRes.headers['set-cookie']);

      const createWsRes = await request(app.getHttpServer())
        .post('/api/v1/workspaces')
        .set(CSRF_HEADER)
        .set('Cookie', sessionCookie)
        .send({
          name: 'Cairo Boutique',
          defaultLanguage: 'en',
          timezone: 'Africa/Cairo',
        })
        .expect(201);

      expect(createWsRes.body).toMatchObject({
        name: 'Cairo Boutique',
        slug: 'cairo-boutique',
        defaultLanguage: 'en',
        timezone: 'Africa/Cairo',
        role: 'owner',
      });

      const meRes = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', sessionCookie)
        .expect(200);

      expect(meRes.body.activeWorkspace).toEqual(createWsRes.body);
      expect(meRes.body.workspaces).toEqual([createWsRes.body]);
    });

    it('validates payloads with 400 VALIDATION_ERROR and enforces 5/min rate limit with 429 RATE_LIMITED', async () => {
      const badRes = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'A',
          email: 'not-an-email',
          password: 'short',
          workspace: {
            name: 'Valid Name',
            timezone: 'Invalid/Timezone_Zone',
          },
        })
        .expect(400);

      expect(badRes.body.code).toBe(AuthErrorCode.ValidationError);
      expect(badRes.body.details).toBeDefined();

      // 4 more requests reach the 5/min register limit; the 6th must return 429 RATE_LIMITED
      await Promise.all(
        [2, 3, 4, 5].map((attempt) =>
          request(app.getHttpServer())
            .post('/api/v1/auth/register')
            .set(CSRF_HEADER)
            .send({
              fullName: `User ${attempt}`,
              email: `user${attempt}@example.com`,
              password: 'correct-horse-battery',
            })
            .expect(201),
        ),
      );

      const throttledRes = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'User Six',
          email: 'user6@example.com',
          password: 'correct-horse-battery',
        })
        .expect(429);

      expect(throttledRes.body.code).toBe(AuthErrorCode.RateLimited);
    });
  });

  describe('US2: Sign In, Session Persistence, CSRF & Sign Out', () => {
    it('signs in valid users, rejects unknown/wrong/suspended with identical 401 INVALID_CREDENTIALS, and revokes on logout', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'Karim Adel',
          email: 'karim@clinic.com',
          password: 'correct-horse-battery',
          workspace: { name: 'Karim Dental' },
        })
        .expect(201);

      const unknownEmailRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set(CSRF_HEADER)
        .send({
          email: 'nobody@clinic.com',
          password: 'correct-horse-battery',
        })
        .expect(401);

      const wrongPassRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set(CSRF_HEADER)
        .send({
          email: 'karim@clinic.com',
          password: 'wrong-password-attempt',
        })
        .expect(401);

      expect(unknownEmailRes.body).toMatchObject({
        code: AuthErrorCode.InvalidCredentials,
        message: 'Invalid email or password.',
      });
      expect(wrongPassRes.body.code).toBe(unknownEmailRes.body.code);
      expect(wrongPassRes.body.message).toBe(unknownEmailRes.body.message);

      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set(CSRF_HEADER)
        .send({
          email: 'KARIM@clinic.com',
          password: 'correct-horse-battery',
        })
        .expect(200);

      const sessionCookie = extractSessionCookie(loginRes.headers['set-cookie']);
      expect(loginRes.body.activeWorkspace.name).toBe('Karim Dental');

      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set(CSRF_HEADER)
        .set('Cookie', sessionCookie)
        .expect(204);

      // Replaying the revoked session cookie must immediately fail with 401
      const afterLogoutRes = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', sessionCookie)
        .expect(401);
      expect(afterLogoutRes.body.code).toBe(AuthErrorCode.Unauthenticated);

      // Suspending the user must also return identical 401 INVALID_CREDENTIALS
      await prisma.user.update({
        where: { email: 'karim@clinic.com' },
        data: { status: 'suspended' },
      });

      const suspendedRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set(CSRF_HEADER)
        .send({
          email: 'karim@clinic.com',
          password: 'correct-horse-battery',
        })
        .expect(401);

      expect(suspendedRes.body.code).toBe(AuthErrorCode.InvalidCredentials);
      expect(suspendedRes.body.message).toBe('Invalid email or password.');
    });

    it('rejects mutating requests missing X-Repix-Client header with 403 CSRF_HEADER_MISSING and throttles login after 10/min', async () => {
      const csrfRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: 'karim@clinic.com',
          password: 'correct-horse-battery',
        })
        .expect(403);

      expect(csrfRes.body.code).toBe(AuthErrorCode.CsrfHeaderMissing);

      throttlerStorage.reset();
      await Promise.all(
        Array.from({ length: 10 }, () =>
          request(app.getHttpServer())
            .post('/api/v1/auth/login')
            .set(CSRF_HEADER)
            .send({
              email: 'nobody@clinic.com',
              password: 'wrong-password-123',
            })
            .expect(401),
        ),
      );

      const throttledLogin = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set(CSRF_HEADER)
        .send({
          email: 'nobody@clinic.com',
          password: 'wrong-password-123',
        })
        .expect(429);

      expect(throttledLogin.body.code).toBe(AuthErrorCode.RateLimited);
    });
  });

  describe('US3: Cross-Tenant Isolation Negative Tests & Multi-Workspace Switching', () => {
    it('blocks User A from reading or switching into Workspace B (403 TENANT_ACCESS_DENIED + workspace.access_denied audit log)', async () => {
      const resA = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'Owner A',
          email: 'owner-a@clinic.com',
          password: 'correct-horse-battery',
          workspace: { name: 'Workspace A', slug: 'workspace-a' },
        })
        .expect(201);

      const resB = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'Owner B',
          email: 'owner-b@clinic.com',
          password: 'correct-horse-battery',
          workspace: { name: 'Secret Workspace B', slug: 'workspace-b' },
        })
        .expect(201);

      const cookieA = extractSessionCookie(resA.headers['set-cookie']);
      const userAId: string = resA.body.user.id;
      const workspaceBId: string = resB.body.activeWorkspace.id;

      const forbiddenRead = await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${workspaceBId}`)
        .set('Cookie', cookieA)
        .expect(403);

      expect(forbiddenRead.body).toMatchObject({
        code: AuthErrorCode.TenantAccessDenied,
      });
      expect(JSON.stringify(forbiddenRead.body)).not.toContain('Secret Workspace B');

      const forbiddenSwitch = await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${workspaceBId}/switch`)
        .set(CSRF_HEADER)
        .set('Cookie', cookieA)
        .expect(403);

      expect(forbiddenSwitch.body).toMatchObject({
        code: AuthErrorCode.TenantAccessDenied,
      });

      const deniedLogs = await prisma.auditLog.findMany({
        where: {
          action: AuditAction.WorkspaceAccessDenied,
          actorUserId: userAId,
          tenantId: workspaceBId,
          outcome: 'denied',
        },
      });
      expect(deniedLogs).toHaveLength(2);
    });

    it('allows multi-workspace owner to list & switch workspaces, and immediately blocks mid-session revoked membership', async () => {
      const registerRes = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'Multi Owner',
          email: 'multi@repix.ai',
          password: 'correct-horse-battery',
          workspace: { name: 'First Branch', slug: 'first-branch' },
        })
        .expect(201);

      const cookie = extractSessionCookie(registerRes.headers['set-cookie']);
      const firstWsId: string = registerRes.body.activeWorkspace.id;
      const userId: string = registerRes.body.user.id;

      const secondWsRes = await request(app.getHttpServer())
        .post('/api/v1/workspaces')
        .set(CSRF_HEADER)
        .set('Cookie', cookie)
        .send({
          name: 'Second Branch',
          slug: 'second-branch',
          defaultLanguage: 'en',
        })
        .expect(201);

      const secondWsId: string = secondWsRes.body.id;

      const listRes = await request(app.getHttpServer())
        .get('/api/v1/workspaces')
        .set('Cookie', cookie)
        .expect(200);
      expect(listRes.body.items).toHaveLength(2);

      // Switch back to first workspace
      const switchRes = await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${firstWsId}/switch`)
        .set(CSRF_HEADER)
        .set('Cookie', cookie)
        .expect(200);
      expect(switchRes.body.activeWorkspace.id).toBe(firstWsId);

      // Revoke membership in First Branch mid-session
      await prisma.tenantMember.update({
        where: {
          tenantId_userId: {
            tenantId: firstWsId,
            userId,
          },
        },
        data: { status: 'revoked' },
      });

      // Reading First Branch immediately fails with 403 TENANT_ACCESS_DENIED
      await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${firstWsId}`)
        .set('Cookie', cookie)
        .expect(403);

      // GET /auth/me falls back cleanly so revoked workspace is no longer active
      const meAfterRevoke = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', cookie)
        .expect(200);
      expect(meAfterRevoke.body.workspaces).toHaveLength(1);
      expect(meAfterRevoke.body.workspaces[0].id).toBe(secondWsId);
      expect(meAfterRevoke.body.activeWorkspace).toBeNull();
    });
  });

  describe('US4: Password Recovery & All-Session Revocation', () => {
    it('returns uniform 202 on forgot-password, consumes single-use token, revokes ALL prior sessions, and rejects replay/expired tokens', async () => {
      const regRes = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set(CSRF_HEADER)
        .send({
          fullName: 'Mona Said',
          email: 'mona@clinic.com',
          password: 'old-password-12345',
          workspace: { name: 'Mona Aesthetics' },
        })
        .expect(201);

      const sessionCookieDevice1 = extractSessionCookie(regRes.headers['set-cookie']);

      // Create a second active session (Device 2)
      const loginDevice2 = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set(CSRF_HEADER)
        .send({
          email: 'mona@clinic.com',
          password: 'old-password-12345',
        })
        .expect(200);
      const sessionCookieDevice2 = extractSessionCookie(loginDevice2.headers['set-cookie']);

      // Unknown email returns identical 202 body
      const unknownForgot = await request(app.getHttpServer())
        .post('/api/v1/auth/forgot-password')
        .set(CSRF_HEADER)
        .send({ email: 'does-not-exist@clinic.com' })
        .expect(202);

      const registeredForgot = await request(app.getHttpServer())
        .post('/api/v1/auth/forgot-password')
        .set(CSRF_HEADER)
        .send({ email: 'MONA@clinic.com' })
        .expect(202);

      expect(registeredForgot.body).toEqual({ accepted: true });
      expect(unknownForgot.body).toEqual(registeredForgot.body);

      const dispatched = mailSender.getLatestForEmail('mona@clinic.com');
      expect(dispatched).toBeDefined();
      const rawToken = dispatched!.rawToken;

      // Complete password reset
      const resetRes = await request(app.getHttpServer())
        .post('/api/v1/auth/reset-password')
        .set(CSRF_HEADER)
        .send({
          token: rawToken,
          newPassword: 'brand-new-password-987',
        })
        .expect(200);
      expect(resetRes.body).toEqual({ reset: true });

      // Both pre-existing sessions MUST now be revoked (SC-004)
      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', sessionCookieDevice1)
        .expect(401);
      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', sessionCookieDevice2)
        .expect(401);

      // Replaying the same reset token fails with 400 RESET_TOKEN_INVALID
      const replayRes = await request(app.getHttpServer())
        .post('/api/v1/auth/reset-password')
        .set(CSRF_HEADER)
        .send({
          token: rawToken,
          newPassword: 'another-password-1234',
        })
        .expect(400);
      expect(replayRes.body.code).toBe(AuthErrorCode.ResetTokenInvalid);

      // Expired token fails with 400 RESET_TOKEN_INVALID
      await request(app.getHttpServer())
        .post('/api/v1/auth/forgot-password')
        .set(CSRF_HEADER)
        .send({ email: 'mona@clinic.com' })
        .expect(202);
      const secondDispatch = mailSender.getLatestForEmail('mona@clinic.com');
      expect(secondDispatch).toBeDefined();
      await prisma.passwordResetToken.update({
        where: { tokenHash: hashOpaqueToken(secondDispatch!.rawToken) },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });

      const expiredRes = await request(app.getHttpServer())
        .post('/api/v1/auth/reset-password')
        .set(CSRF_HEADER)
        .send({
          token: secondDispatch!.rawToken,
          newPassword: 'another-password-5678',
        })
        .expect(400);
      expect(expiredRes.body.code).toBe(AuthErrorCode.ResetTokenInvalid);

      // Old password no longer works; new password succeeds
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set(CSRF_HEADER)
        .send({
          email: 'mona@clinic.com',
          password: 'old-password-12345',
        })
        .expect(401);

      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set(CSRF_HEADER)
        .send({
          email: 'mona@clinic.com',
          password: 'brand-new-password-987',
        })
        .expect(200);

      // 5/min rate limit on forgot-password
      throttlerStorage.reset();
      await Promise.all(
        Array.from({ length: 5 }, () =>
          request(app.getHttpServer())
            .post('/api/v1/auth/forgot-password')
            .set(CSRF_HEADER)
            .send({ email: 'mona@clinic.com' })
            .expect(202),
        ),
      );
      const throttledForgot = await request(app.getHttpServer())
        .post('/api/v1/auth/forgot-password')
        .set(CSRF_HEADER)
        .send({ email: 'mona@clinic.com' })
        .expect(429);
      expect(throttledForgot.body.code).toBe(AuthErrorCode.RateLimited);
    });
  });
});
