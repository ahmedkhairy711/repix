import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { setRequestSession } from '../../common/decorators/auth.decorators.js';
import type { RecordAuditParams } from '../audit/audit.service.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { PlatformAdminGuard } from './platform-admin.guard.js';

async function createGuard(
  allowlist: string[],
  record: (params: RecordAuditParams) => Promise<void>,
): Promise<PlatformAdminGuard> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      PlatformAdminGuard,
      {
        provide: ConfigService,
        useValue: { get: () => allowlist },
      },
      {
        provide: AuditService,
        useValue: { record },
      },
    ],
  }).compile();
  return moduleRef.get(PlatformAdminGuard);
}

describe('PlatformAdminGuard', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const record = vi.fn<(params: RecordAuditParams) => Promise<void>>();
    const guard = await createGuard(['founder@repix.ai'], record);

    await expect(guard.verifyRequest({ headers: {} })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(record).not.toHaveBeenCalled();
  });

  it('fails closed when allowlist is empty and records platform.admin_denied', async () => {
    const record = vi
      .fn<(params: RecordAuditParams) => Promise<void>>()
      .mockResolvedValue(undefined);
    const guard = await createGuard([], record);

    const req = { headers: {} };
    setRequestSession(req, {
      sessionId: 's1',
      activeTenantId: null,
      user: {
        id: 'u1',
        email: 'founder@repix.ai',
        fullName: 'Founder',
        preferredLanguage: 'ar',
      },
    });

    await expect(guard.verifyRequest(req)).rejects.toBeInstanceOf(ForbiddenException);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.PlatformAdminDenied,
        outcome: 'denied',
        actorUserId: 'u1',
      }),
    );
  });

  it('rejects non-allowlisted user with 403 and allows allowlisted email case-insensitively', async () => {
    const record = vi
      .fn<(params: RecordAuditParams) => Promise<void>>()
      .mockResolvedValue(undefined);
    const guard = await createGuard(['founder@repix.ai'], record);

    const regularReq = { headers: {} };
    setRequestSession(regularReq, {
      sessionId: 's2',
      activeTenantId: null,
      user: {
        id: 'u2',
        email: 'customer@company.com',
        fullName: 'Customer',
        preferredLanguage: 'ar',
      },
    });
    await expect(guard.verifyRequest(regularReq)).rejects.toBeInstanceOf(ForbiddenException);

    const adminReq = { headers: {} };
    setRequestSession(adminReq, {
      sessionId: 's3',
      activeTenantId: null,
      user: {
        id: 'u1',
        email: 'Founder@Repix.ai',
        fullName: 'Founder',
        preferredLanguage: 'ar',
      },
    });
    await expect(guard.verifyRequest(adminReq)).resolves.toBe(true);
  });
});
