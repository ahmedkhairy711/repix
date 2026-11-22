import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import type { RecordAuditParams } from '../../modules/audit/audit.service.js';
import { AuditAction, AuditService } from '../../modules/audit/audit.service.js';
import { getRequestWorkspace, setRequestSession } from '../decorators/auth.decorators.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { WorkspaceGuardRequest } from './workspace-membership.guard.js';
import { WorkspaceMembershipGuard } from './workspace-membership.guard.js';

const WORKSPACE_A_ID = '11111111-1111-4111-8111-111111111111';
const WORKSPACE_B_ID = '22222222-2222-4222-8222-222222222222';
const USER_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

interface MockTenantLookupResult {
  id: string;
  name: string;
  slug: string;
  defaultLanguage: 'ar' | 'en';
  timezone: string;
  status: 'active' | 'suspended';
  planTier?: 'trial' | 'starter' | 'growth' | 'enterprise';
  trialEndsAt?: Date | null;
  statusReason?: string | null;
  members: Array<{ role: 'owner' | 'admin' | 'agent'; status: 'active' | 'revoked' }>;
}

async function createGuardHarness(
  findUnique: (args: unknown) => Promise<MockTenantLookupResult | null>,
  record: (params: RecordAuditParams) => Promise<void>,
): Promise<WorkspaceMembershipGuard> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      WorkspaceMembershipGuard,
      {
        provide: PrismaService,
        useValue: { tenant: { findUnique } },
      },
      {
        provide: AuditService,
        useValue: { record },
      },
    ],
  }).compile();

  return moduleRef.get(WorkspaceMembershipGuard);
}

describe('WorkspaceMembershipGuard', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const findUnique = vi.fn<(args: unknown) => Promise<MockTenantLookupResult | null>>();
    const record = vi.fn<(params: RecordAuditParams) => Promise<void>>();
    const guard = await createGuardHarness(findUnique, record);

    const req: WorkspaceGuardRequest = { params: {}, headers: {} };
    await expect(guard.verifyRequest(req)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('denies cross-tenant access with 403 TENANT_ACCESS_DENIED and records workspace.access_denied', async () => {
    const findUnique = vi
      .fn<(args: unknown) => Promise<MockTenantLookupResult | null>>()
      .mockResolvedValue({
        id: WORKSPACE_B_ID,
        name: 'Other Clinic',
        slug: 'other-clinic',
        defaultLanguage: 'ar',
        timezone: 'Africa/Cairo',
        status: 'active',
        members: [],
      });
    const record = vi
      .fn<(params: RecordAuditParams) => Promise<void>>()
      .mockResolvedValue(undefined);
    const guard = await createGuardHarness(findUnique, record);

    const req: WorkspaceGuardRequest = {
      params: { workspaceId: WORKSPACE_B_ID },
      headers: { 'x-request-id': 'req-cross-tenant-1' },
    };
    setRequestSession(req, {
      sessionId: 'sess-1',
      activeTenantId: WORKSPACE_A_ID,
      user: {
        id: USER_A_ID,
        email: 'owner@clinic-a.com',
        fullName: 'Owner A',
        preferredLanguage: 'ar',
      },
    });

    await expect(guard.verifyRequest(req)).rejects.toBeInstanceOf(ForbiddenException);
    expect(record).toHaveBeenCalledWith({
      action: AuditAction.WorkspaceAccessDenied,
      outcome: 'denied',
      tenantId: WORKSPACE_B_ID,
      actorUserId: USER_A_ID,
      targetType: 'workspace',
      targetId: WORKSPACE_B_ID,
      requestId: 'req-cross-tenant-1',
    });
  });

  it('denies suspended workspaces even when membership row exists', async () => {
    const findUnique = vi
      .fn<(args: unknown) => Promise<MockTenantLookupResult | null>>()
      .mockResolvedValue({
        id: WORKSPACE_A_ID,
        name: 'Suspended Clinic',
        slug: 'suspended-clinic',
        defaultLanguage: 'ar',
        timezone: 'Africa/Cairo',
        status: 'suspended',
        members: [{ role: 'owner', status: 'active' }],
      });
    const record = vi
      .fn<(params: RecordAuditParams) => Promise<void>>()
      .mockResolvedValue(undefined);
    const guard = await createGuardHarness(findUnique, record);

    const req: WorkspaceGuardRequest = {
      params: { workspaceId: WORKSPACE_A_ID },
      headers: {},
    };
    setRequestSession(req, {
      sessionId: 'sess-1',
      activeTenantId: WORKSPACE_A_ID,
      user: {
        id: USER_A_ID,
        email: 'owner@clinic-a.com',
        fullName: 'Owner A',
        preferredLanguage: 'ar',
      },
    });

    await expect(guard.verifyRequest(req)).rejects.toBeInstanceOf(ForbiddenException);
    expect(record).toHaveBeenCalledTimes(1);
  });

  it('attaches verified workspace summary when active membership and active tenant match', async () => {
    const findUnique = vi
      .fn<(args: unknown) => Promise<MockTenantLookupResult | null>>()
      .mockResolvedValue({
        id: WORKSPACE_A_ID,
        name: 'Noor Clinic',
        slug: 'noor-clinic',
        defaultLanguage: 'ar',
        timezone: 'Africa/Cairo',
        status: 'active',
        members: [{ role: 'owner', status: 'active' }],
      });
    const record = vi
      .fn<(params: RecordAuditParams) => Promise<void>>()
      .mockResolvedValue(undefined);
    const guard = await createGuardHarness(findUnique, record);

    const req: WorkspaceGuardRequest = {
      params: { workspaceId: WORKSPACE_A_ID },
      headers: {},
    };
    setRequestSession(req, {
      sessionId: 'sess-1',
      activeTenantId: WORKSPACE_A_ID,
      user: {
        id: USER_A_ID,
        email: 'owner@clinic-a.com',
        fullName: 'Owner A',
        preferredLanguage: 'ar',
      },
    });

    const allowed = await guard.verifyRequest(req);
    expect(allowed).toBe(true);
    expect(record).not.toHaveBeenCalled();
    expect(getRequestWorkspace(req)).toMatchObject({
      id: WORKSPACE_A_ID,
      name: 'Noor Clinic',
      slug: 'noor-clinic',
      defaultLanguage: 'ar',
      timezone: 'Africa/Cairo',
      role: 'owner',
      accessState: 'active',
    });
  });

  it('allows read-only GET on expired trials but blocks POST mutations with 403 TRIAL_EXPIRED', async () => {
    const findUnique = vi
      .fn<(args: unknown) => Promise<MockTenantLookupResult | null>>()
      .mockResolvedValue({
        id: WORKSPACE_A_ID,
        name: 'Expired Clinic',
        slug: 'expired-clinic',
        defaultLanguage: 'ar',
        timezone: 'Africa/Cairo',
        status: 'active',
        planTier: 'trial',
        trialEndsAt: new Date('2020-01-01T00:00:00.000Z'),
        members: [{ role: 'owner', status: 'active' }],
      });
    const record = vi
      .fn<(params: RecordAuditParams) => Promise<void>>()
      .mockResolvedValue(undefined);
    const guard = await createGuardHarness(findUnique, record);

    const session = {
      sessionId: 'sess-1',
      activeTenantId: WORKSPACE_A_ID,
      user: {
        id: USER_A_ID,
        email: 'owner@clinic-a.com',
        fullName: 'Owner A',
        preferredLanguage: 'ar' as const,
      },
    };

    const getReq: WorkspaceGuardRequest = {
      method: 'GET',
      params: { workspaceId: WORKSPACE_A_ID },
      headers: {},
    };
    setRequestSession(getReq, session);
    await expect(guard.verifyRequest(getReq)).resolves.toBe(true);

    const postReq: WorkspaceGuardRequest = {
      method: 'POST',
      params: { workspaceId: WORKSPACE_A_ID },
      headers: {},
    };
    setRequestSession(postReq, session);
    await expect(guard.verifyRequest(postReq)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
