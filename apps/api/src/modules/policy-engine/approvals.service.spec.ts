import { Test } from '@nestjs/testing';
import { ApprovalRequestStatus, AuthErrorCode } from '@repix/contracts';
import { vi } from 'vitest';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { ApprovalsService } from './approvals.service.js';

async function createServiceWithMockRow(row: Record<string, unknown>) {
  const update = vi.fn<() => Promise<unknown>>().mockResolvedValue({
    ...row,
    status: ApprovalRequestStatus.Approved,
    decidedByExternalUserId: 'mgr_12',
    decidedByWorkspaceUserId: null,
    decisionReason: 'Approved',
    decidedAt: new Date(),
  });
  const findFirst = vi.fn<() => Promise<unknown>>().mockResolvedValue(row);
  const recordAudit = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

  const tx = {
    approvalRequest: { findFirst, update },
  };
  const prisma = {
    $transaction: vi.fn<(cb: (client: typeof tx) => Promise<unknown>) => Promise<unknown>>((cb) =>
      cb(tx),
    ),
  };

  const moduleRef = await Test.createTestingModule({
    providers: [
      ApprovalsService,
      { provide: PrismaService, useValue: prisma },
      { provide: AuditService, useValue: { record: recordAudit } },
    ],
  }).compile();

  return { service: moduleRef.get(ApprovalsService), update, recordAudit };
}

describe('ApprovalsService', () => {
  const baseRow = {
    id: 'apr-1',
    tenantId: 't-1',
    systemId: 'sys-1',
    actionId: 'act-1',
    executionId: 'exec-1',
    requestedByExternalUserId: 'emp_482',
    requestedByName: 'Sara',
    requiredApproverRoles: ['sales_manager'],
    summaryText: 'Create quote with 15% discount',
    payloadHash: 'a'.repeat(64),
    redactedPayloadJson: { discount_pct: 15 },
    status: ApprovalRequestStatus.Pending,
    decidedByExternalUserId: null,
    decidedByWorkspaceUserId: null,
    decisionReason: null,
    decidedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    createdAt: new Date(),
    updatedAt: new Date(),
    action: { slug: 'create_quote', displayNameAr: 'عرض سعر', displayNameEn: 'Create Quote' },
  };

  it('forbids self-approval by the original requester', async () => {
    const { service } = await createServiceWithMockRow(baseRow);
    await expect(
      service.decide(
        't-1',
        'apr-1',
        { kind: 'external_manager', externalUserId: 'emp_482', externalRoles: ['sales_manager'] },
        { decision: 'approve' },
      ),
    ).rejects.toMatchObject({
      response: { code: AuthErrorCode.ApprovalSelfDecisionForbidden },
    });
  });

  it('forbids approval by an external user lacking requiredApproverRoles', async () => {
    const { service } = await createServiceWithMockRow(baseRow);
    await expect(
      service.decide(
        't-1',
        'apr-1',
        { kind: 'external_manager', externalUserId: 'emp_999', externalRoles: ['sales_agent'] },
        { decision: 'approve' },
      ),
    ).rejects.toMatchObject({
      response: { code: AuthErrorCode.ApprovalRoleInsufficient },
    });
  });

  it('allows an authorized manager to approve and records an audit event', async () => {
    const { service, recordAudit } = await createServiceWithMockRow(baseRow);
    const result = await service.decide(
      't-1',
      'apr-1',
      { kind: 'external_manager', externalUserId: 'mgr_12', externalRoles: ['sales_manager'] },
      { decision: 'approve', reason: 'Approved' },
    );
    expect(result.status).toBe(ApprovalRequestStatus.Approved);
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'approval.approved' }),
      expect.anything(),
    );
  });
});
