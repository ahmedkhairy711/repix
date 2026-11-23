import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  ApprovalRequestDto,
  ApprovalRequestStatus,
  AuthErrorCode,
  DecideApprovalInput,
  TenantRole,
} from '@repix/contracts';
import { MAIL_SENDER, type MailSender } from '../../common/mail/mail-sender.interface.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AuditOutcome, Prisma } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';

const DEFAULT_APPROVAL_TTL_MS = 24 * 60 * 60 * 1000;
const UNIVERSAL_MANAGER_ROLES = new Set(['owner', 'admin']);
const DEFAULT_TIER2_MANAGER_ROLES = new Set([
  'owner',
  'admin',
  'manager',
  'sales_manager',
  'finance_admin',
]);

export interface CreateApprovalParams {
  tenantId: string;
  systemId: string;
  actionId: string;
  executionId: string;
  requestedByExternalUserId: string;
  requestedByName?: string | null;
  requiredApproverRoles: string[];
  summaryText: string;
  payloadHash: string;
  redactedPayload: Record<string, unknown>;
  ttlMs?: number;
  requestId?: string | null;
}

export interface ApprovalDecider {
  kind: 'external_manager' | 'workspace_admin';
  externalUserId?: string;
  externalRoles?: string[];
  workspaceUserId?: string;
}

function asRecord(val: unknown): Record<string, unknown> {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return Object.fromEntries(Object.entries(val));
  }
  return {};
}

function toJsonValue(val: Record<string, unknown>): Prisma.InputJsonValue {
  const out: Record<string, Prisma.InputJsonValue | null> = {};
  for (const [k, v] of Object.entries(val)) {
    if (v === undefined) {
      continue;
    }
    if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      out[k] = v;
    } else if (typeof v === 'object' && !Array.isArray(v)) {
      out[k] = toJsonValue(Object.fromEntries(Object.entries(v)));
    }
  }
  return out;
}

type ApprovalWithAction = Prisma.ApprovalRequestGetPayload<{
  include: { action: { select: { slug: true; displayNameAr: true; displayNameEn: true } } };
}>;

function toApprovalDto(row: ApprovalWithAction): ApprovalRequestDto {
  return {
    id: row.id,
    systemId: row.systemId,
    actionId: row.actionId,
    actionSlug: row.action.slug,
    actionDisplayNameAr: row.action.displayNameAr,
    actionDisplayNameEn: row.action.displayNameEn,
    executionId: row.executionId,
    requestedByExternalUserId: row.requestedByExternalUserId,
    requestedByName: row.requestedByName,
    requiredApproverRoles: row.requiredApproverRoles,
    summaryText: row.summaryText,
    redactedPayloadJson: asRecord(row.redactedPayloadJson),
    status: row.status,
    decidedByExternalUserId: row.decidedByExternalUserId,
    decidedByWorkspaceUserId: row.decidedByWorkspaceUserId,
    decisionReason: row.decisionReason,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class ApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional() @Inject(MAIL_SENDER) private readonly mailSender?: MailSender,
  ) {}

  async createRequest(params: CreateApprovalParams): Promise<ApprovalRequestDto> {
    const expiresAt = new Date(Date.now() + (params.ttlMs ?? DEFAULT_APPROVAL_TTL_MS));
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.approvalRequest.create({
        data: {
          tenantId: params.tenantId,
          systemId: params.systemId,
          actionId: params.actionId,
          executionId: params.executionId,
          requestedByExternalUserId: params.requestedByExternalUserId,
          requestedByName: params.requestedByName ?? null,
          requiredApproverRoles: params.requiredApproverRoles,
          summaryText: params.summaryText.slice(0, 500),
          payloadHash: params.payloadHash,
          redactedPayloadJson: toJsonValue(params.redactedPayload),
          status: ApprovalRequestStatus.Pending,
          expiresAt,
        },
        include: { action: { select: { slug: true, displayNameAr: true, displayNameEn: true } } },
      });

      await this.auditService.record(
        {
          action: AuditAction.ApprovalRequested,
          outcome: AuditOutcome.success,
          tenantId: params.tenantId,
          targetType: 'approval_request',
          targetId: row.id,
          requestId: params.requestId,
          metadata: {
            executionId: row.executionId,
            requestedByExternalUserId: row.requestedByExternalUserId,
            requiredApproverRoles: row.requiredApproverRoles,
          },
        },
        tx,
      );

      return row;
    });

    const dto = toApprovalDto(created);
    await this.notifyWorkspaceManagers(params.tenantId, dto);
    return dto;
  }

  private async notifyWorkspaceManagers(
    tenantId: string,
    approval: ApprovalRequestDto,
  ): Promise<void> {
    if (!this.mailSender?.sendApprovalNotificationEmail) {
      return;
    }
    try {
      const [tenant, managers] = await Promise.all([
        this.prisma.tenant.findUnique({
          where: { id: tenantId },
          select: { name: true },
        }),
        this.prisma.tenantMember.findMany({
          where: {
            tenantId,
            role: { in: [TenantRole.Owner, TenantRole.Admin] },
          },
          include: { user: { select: { email: true } } },
          take: 10,
        }),
      ]);
      const workspaceName = tenant?.name ?? 'Repix Workspace';
      for (const member of managers) {
        if (!member.user.email) {
          continue;
        }
        // Best-effort sequential dispatch to avoid bursting mail transport
        // oxlint-disable-next-line eslint/no-await-in-loop
        await this.mailSender.sendApprovalNotificationEmail({
          toEmail: member.user.email,
          workspaceName,
          actionSlug: approval.actionSlug,
          actionDisplayName: approval.actionDisplayNameAr || approval.actionDisplayNameEn,
          requestedBy: approval.requestedByName ?? approval.requestedByExternalUserId,
          summaryText: approval.summaryText,
          approvalUrl: '/app/copilot',
        });
      }
    } catch {
      // Notification dispatch must never roll back an already-persisted approval request
    }
  }

  async listForWorkspace(
    tenantId: string,
    status?: ApprovalRequestStatus,
  ): Promise<ApprovalRequestDto[]> {
    const rows = await this.prisma.approvalRequest.findMany({
      where: { tenantId, ...(status ? { status } : {}) },
      include: { action: { select: { slug: true, displayNameAr: true, displayNameEn: true } } },
      orderBy: [{ createdAt: 'desc' }],
      take: 100,
    });
    return rows.map((row) => toApprovalDto(row));
  }

  /**
   * Powers the role-aware "Approvals" tab inside the Embedded Widget for
   * external CRM managers without requiring a separate Repix account.
   */
  async listPendingForExternalManager(
    tenantId: string,
    systemId: string,
    externalUserId: string,
    managerRoles: readonly string[],
  ): Promise<ApprovalRequestDto[]> {
    if (managerRoles.length === 0) {
      return [];
    }
    const isUniversalManager = managerRoles.some((r) => UNIVERSAL_MANAGER_ROLES.has(r));
    const isAnyManager =
      isUniversalManager || managerRoles.some((r) => DEFAULT_TIER2_MANAGER_ROLES.has(r));
    const now = new Date();
    const rows = await this.prisma.approvalRequest.findMany({
      where: {
        tenantId,
        systemId,
        status: ApprovalRequestStatus.Pending,
        expiresAt: { gt: now },
        NOT: { requestedByExternalUserId: externalUserId },
        ...(isUniversalManager
          ? {}
          : isAnyManager
            ? {
                OR: [
                  { requiredApproverRoles: { isEmpty: true } },
                  { requiredApproverRoles: { hasSome: [...managerRoles] } },
                ],
              }
            : { requiredApproverRoles: { hasSome: [...managerRoles] } }),
      },
      include: { action: { select: { slug: true, displayNameAr: true, displayNameEn: true } } },
      orderBy: [{ createdAt: 'desc' }],
      take: 50,
    });
    return rows.map((row) => toApprovalDto(row));
  }

  async decide(
    tenantId: string,
    approvalId: string,
    decider: ApprovalDecider,
    input: DecideApprovalInput,
    requestId?: string | null,
  ): Promise<ApprovalRequestDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.approvalRequest.findFirst({
        where: { id: approvalId, tenantId },
        include: { action: { select: { slug: true, displayNameAr: true, displayNameEn: true } } },
      });

      if (!existing) {
        throw new NotFoundException({
          code: AuthErrorCode.ApprovalRequestNotFound,
          message: 'Approval request not found',
        });
      }

      if (existing.status !== ApprovalRequestStatus.Pending) {
        throw new ConflictException({
          code: AuthErrorCode.ApprovalAlreadyDecided,
          message: 'Approval request has already been decided',
        });
      }

      if (existing.expiresAt.getTime() <= Date.now()) {
        await tx.approvalRequest.update({
          where: { id: existing.id },
          data: { status: ApprovalRequestStatus.Expired },
        });
        throw new ConflictException({
          code: AuthErrorCode.ApprovalExpired,
          message: 'Approval request has expired',
        });
      }

      if (decider.kind === 'external_manager') {
        if (decider.externalUserId === existing.requestedByExternalUserId) {
          throw new ForbiddenException({
            code: AuthErrorCode.ApprovalSelfDecisionForbidden,
            message: 'Requesters cannot approve or reject their own action request',
          });
        }
        const roles = decider.externalRoles ?? [];
        const isUniversalManager = roles.some((r) => UNIVERSAL_MANAGER_ROLES.has(r));
        const hasApproverRole =
          isUniversalManager ||
          (existing.requiredApproverRoles.length === 0 &&
            roles.some((r) => DEFAULT_TIER2_MANAGER_ROLES.has(r))) ||
          existing.requiredApproverRoles.some((r) => roles.includes(r));
        if (!hasApproverRole) {
          throw new ForbiddenException({
            code: AuthErrorCode.ApprovalRoleInsufficient,
            message: 'Your role is not authorized to decide this approval request',
          });
        }
      }

      const nextStatus =
        input.decision === 'approve'
          ? ApprovalRequestStatus.Approved
          : ApprovalRequestStatus.Rejected;

      const updated = await tx.approvalRequest.update({
        where: { id: existing.id, status: ApprovalRequestStatus.Pending },
        data: {
          status: nextStatus,
          decidedByExternalUserId:
            decider.kind === 'external_manager' ? (decider.externalUserId ?? null) : null,
          decidedByWorkspaceUserId:
            decider.kind === 'workspace_admin' ? (decider.workspaceUserId ?? null) : null,
          decisionReason: input.reason?.trim().slice(0, 500) || null,
          decidedAt: new Date(),
        },
        include: { action: { select: { slug: true, displayNameAr: true, displayNameEn: true } } },
      });

      await this.auditService.record(
        {
          action:
            input.decision === 'approve'
              ? AuditAction.ApprovalApproved
              : AuditAction.ApprovalRejected,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId: decider.workspaceUserId ?? null,
          targetType: 'approval_request',
          targetId: updated.id,
          requestId,
          metadata: {
            executionId: updated.executionId,
            decidedByExternalUserId: updated.decidedByExternalUserId,
          },
        },
        tx,
      );

      return toApprovalDto(updated);
    });
  }
}
