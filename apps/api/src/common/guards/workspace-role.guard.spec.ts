import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { TenantRole } from '@repix/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { RecordAuditParams } from '../../modules/audit/audit.service.js';
import { AuditAction, AuditService } from '../../modules/audit/audit.service.js';
import { setRequestSession, setRequestWorkspace } from '../decorators/auth.decorators.js';
import type { RoleGuardRequest } from './workspace-role.guard.js';
import { WorkspaceRoleGuard } from './workspace-role.guard.js';

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

async function createRoleGuardHarness(record: (params: RecordAuditParams) => Promise<void>) {
  const moduleRef = await Test.createTestingModule({
    providers: [
      WorkspaceRoleGuard,
      Reflector,
      {
        provide: AuditService,
        useValue: { record },
      },
    ],
  }).compile();

  return moduleRef.get(WorkspaceRoleGuard);
}

describe('WorkspaceRoleGuard', () => {
  it('allows access when caller workspace role satisfies required roles', async () => {
    const record = vi.fn<(params: RecordAuditParams) => Promise<void>>();
    const guard = await createRoleGuardHarness(record);

    const req: RoleGuardRequest = { headers: {} };
    setRequestWorkspace(req, {
      id: WORKSPACE_ID,
      name: 'Noor Clinic',
      slug: 'noor-clinic',
      defaultLanguage: 'ar',
      timezone: 'Africa/Cairo',
      role: TenantRole.Admin,
    });

    await expect(guard.verifyRoles(req, [TenantRole.Owner, TenantRole.Admin])).resolves.toBe(true);
    expect(record).not.toHaveBeenCalled();
  });

  it('denies access with 403 INSUFFICIENT_ROLE and audits workspace.role_denied when agent calls admin/owner endpoint', async () => {
    const record = vi
      .fn<(params: RecordAuditParams) => Promise<void>>()
      .mockResolvedValue(undefined);
    const guard = await createRoleGuardHarness(record);

    const req: RoleGuardRequest = {
      headers: { 'x-request-id': 'req-role-denied-1' },
    };
    setRequestSession(req, {
      sessionId: 'sess-1',
      activeTenantId: WORKSPACE_ID,
      user: {
        id: USER_ID,
        email: 'agent@clinic.eg',
        fullName: 'Agent User',
        preferredLanguage: 'ar',
      },
    });
    setRequestWorkspace(req, {
      id: WORKSPACE_ID,
      name: 'Noor Clinic',
      slug: 'noor-clinic',
      defaultLanguage: 'ar',
      timezone: 'Africa/Cairo',
      role: TenantRole.Agent,
    });

    await expect(
      guard.verifyRoles(req, [TenantRole.Owner, TenantRole.Admin]),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(record).toHaveBeenCalledWith({
      action: AuditAction.WorkspaceRoleDenied,
      outcome: 'denied',
      tenantId: WORKSPACE_ID,
      actorUserId: USER_ID,
      targetType: 'workspace',
      targetId: WORKSPACE_ID,
      requestId: 'req-role-denied-1',
      metadata: {
        actualRole: TenantRole.Agent,
        requiredRoles: [TenantRole.Owner, TenantRole.Admin],
      },
    });
  });
});
