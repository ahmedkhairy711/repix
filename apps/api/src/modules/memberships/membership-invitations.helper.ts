import {
  ConflictException,
  ForbiddenException,
  GoneException,
  NotFoundException,
} from '@nestjs/common';
import { AuthErrorCode, TenantRole } from '@repix/contracts';
import type {
  AuthUserDto,
  CreatedWorkspaceInvitationDto,
  PendingUserInvitationListResponseDto,
  SessionStateDto,
  TenantRole as TenantRoleType,
  WorkspaceInvitationDto,
  WorkspaceInvitationListResponseDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import { generateOpaqueToken, hashOpaqueToken } from '../../common/crypto/crypto.util.js';
import type { AuthenticatedSessionContext } from '../../common/decorators/auth.decorators.js';
import type { MailSender } from '../../common/mail/mail-sender.interface.js';
import type { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AuditAction, type AuditService } from '../audit/audit.service.js';
import type { SessionsService } from '../auth/sessions.service.js';
import { evaluateTenantSubscription } from '../tenants/tenant-entitlements.policy.js';
import type { CreateWorkspaceInvitationDto } from './dto/memberships.dto.js';

export const INVITATION_TTL_DAYS = 7;
const INVITATION_TTL_MS = INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000;

export function normalizeInvitationEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function canRoleManageTargetRole(
  actorRole: TenantRoleType,
  targetRole: TenantRoleType,
): boolean {
  if (actorRole === TenantRole.Owner) {
    return true;
  }
  if (actorRole === TenantRole.Admin) {
    return targetRole !== TenantRole.Owner;
  }
  return false;
}

export interface InvitationHelperDeps {
  prisma: PrismaService;
  auditService: AuditService;
  sessionsService: SessionsService;
  mailSender: MailSender;
  webAppUrl: string;
  listActiveWorkspaces: (
    userId: string,
    tx?: Prisma.TransactionClient,
  ) => Promise<WorkspaceSummaryDto[]>;
}

export async function listPendingInvitations(
  prisma: PrismaService,
  workspaceId: string,
): Promise<WorkspaceInvitationListResponseDto> {
  const rows = await prisma.workspaceInvitation.findMany({
    where: { tenantId: workspaceId, status: 'pending', expiresAt: { gt: new Date() } },
    include: { invitedByUser: true },
    orderBy: { createdAt: 'desc' },
  });

  const items: WorkspaceInvitationDto[] = rows.map((row) => ({
    id: row.id,
    workspaceId: row.tenantId,
    email: row.email,
    role: row.role,
    status: row.status,
    invitedByName: row.invitedByUser.fullName,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  }));

  return { items };
}

export async function listUserPendingInvitations(
  prisma: PrismaService,
  user: AuthUserDto,
): Promise<PendingUserInvitationListResponseDto> {
  const email = normalizeInvitationEmail(user.email);
  const rows = await prisma.workspaceInvitation.findMany({
    where: {
      email,
      status: 'pending',
      expiresAt: { gt: new Date() },
      tenant: { status: 'active' },
    },
    include: { tenant: true, invitedByUser: true },
    orderBy: { createdAt: 'desc' },
  });

  return {
    items: rows.map((row) => ({
      id: row.id,
      workspaceId: row.tenantId,
      workspaceName: row.tenant.name,
      workspaceSlug: row.tenant.slug,
      email: row.email,
      role: row.role,
      invitedByName: row.invitedByUser.fullName,
      expiresAt: row.expiresAt.toISOString(),
    })),
  };
}

export async function createWorkspaceInvitation(
  deps: InvitationHelperDeps,
  params: {
    workspace: WorkspaceSummaryDto;
    actor: AuthUserDto;
    dto: CreateWorkspaceInvitationDto;
    requestId: string | null;
  },
): Promise<CreatedWorkspaceInvitationDto> {
  const { workspace, actor, dto, requestId } = params;

  if (!canRoleManageTargetRole(workspace.role, dto.role)) {
    await deps.auditService.record({
      action: AuditAction.WorkspaceRoleDenied,
      outcome: 'denied',
      tenantId: workspace.id,
      actorUserId: actor.id,
      targetType: 'workspace_invitation',
      requestId,
      metadata: { actualRole: workspace.role, requestedInviteRole: dto.role },
    });
    throw new ForbiddenException({
      code: AuthErrorCode.InsufficientRole,
      message: 'Only a workspace Owner can invite another Owner.',
    });
  }

  const email = normalizeInvitationEmail(dto.email);
  const rawToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

  const created = await deps.prisma.$transaction(async (tx) => {
    const existingMember = await tx.tenantMember.findFirst({
      where: { tenantId: workspace.id, status: 'active', user: { email } },
    });

    if (existingMember) {
      throw new ConflictException({
        code: AuthErrorCode.MemberAlreadyActive,
        message: 'This user is already an active member of the workspace.',
      });
    }

    const [activeMembersCount, tenant] = await Promise.all([
      tx.tenantMember.count({ where: { tenantId: workspace.id, status: 'active' } }),
      tx.tenant.findUnique({
        where: { id: workspace.id },
        select: { status: true, planTier: true, trialEndsAt: true, statusReason: true },
      }),
    ]);
    const maxMembers = evaluateTenantSubscription(
      tenant ?? { status: 'active', planTier: 'trial', trialEndsAt: null, statusReason: null },
    ).entitlements.maxMembers;
    if (activeMembersCount >= maxMembers) {
      throw new ConflictException({
        code: AuthErrorCode.MemberLimitReached,
        message: `Workspace plan allows up to ${String(maxMembers)} active team members.`,
      });
    }

    await tx.workspaceInvitation.updateMany({
      where: { tenantId: workspace.id, email, status: 'pending' },
      data: { status: 'revoked', revokedAt: now },
    });

    const invitation = await tx.workspaceInvitation.create({
      data: {
        tenantId: workspace.id,
        email,
        role: dto.role,
        tokenHash,
        status: 'pending',
        invitedByUserId: actor.id,
        expiresAt,
      },
      include: { invitedByUser: true },
    });

    await deps.auditService.record(
      {
        action: AuditAction.MemberInvited,
        outcome: 'success',
        tenantId: workspace.id,
        actorUserId: actor.id,
        targetType: 'workspace_invitation',
        targetId: invitation.id,
        requestId,
        metadata: { role: invitation.role },
      },
      tx,
    );

    return invitation;
  });

  const inviteUrlObj = new URL('/invitations/accept', deps.webAppUrl);
  inviteUrlObj.searchParams.set('token', rawToken);
  const inviteUrl = inviteUrlObj.toString();

  await deps.mailSender.sendWorkspaceInvitationEmail({
    toEmail: email,
    workspaceName: workspace.name,
    invitedByName: actor.fullName,
    role: created.role,
    inviteUrl,
    rawToken,
    expiresInDays: INVITATION_TTL_DAYS,
    preferredLanguage: workspace.defaultLanguage,
  });

  return {
    id: created.id,
    workspaceId: created.tenantId,
    email: created.email,
    role: created.role,
    status: created.status,
    invitedByName: created.invitedByUser.fullName,
    expiresAt: created.expiresAt.toISOString(),
    createdAt: created.createdAt.toISOString(),
    inviteUrl,
  };
}

export async function revokeInvitation(
  deps: InvitationHelperDeps,
  params: {
    workspace: WorkspaceSummaryDto;
    actor: AuthUserDto;
    invitationId: string;
    requestId: string | null;
  },
): Promise<void> {
  const { workspace, actor, invitationId, requestId } = params;

  const existing = await deps.prisma.workspaceInvitation.findFirst({
    where: { id: invitationId, tenantId: workspace.id },
  });

  if (!existing || existing.status !== 'pending') {
    throw new NotFoundException({
      code: AuthErrorCode.InvitationNotFound,
      message: 'Pending invitation not found.',
    });
  }

  if (!canRoleManageTargetRole(workspace.role, existing.role)) {
    await deps.auditService.record({
      action: AuditAction.WorkspaceRoleDenied,
      outcome: 'denied',
      tenantId: workspace.id,
      actorUserId: actor.id,
      targetType: 'workspace_invitation',
      targetId: existing.id,
      requestId,
      metadata: { actualRole: workspace.role, targetInvitationRole: existing.role },
    });
    throw new ForbiddenException({
      code: AuthErrorCode.InsufficientRole,
      message: 'Admins cannot revoke Owner invitations.',
    });
  }

  await deps.prisma.$transaction(async (tx) => {
    await tx.workspaceInvitation.update({
      where: { id: existing.id },
      data: { status: 'revoked', revokedAt: new Date() },
    });

    await deps.auditService.record(
      {
        action: AuditAction.MemberInvitationRevoked,
        outcome: 'success',
        tenantId: workspace.id,
        actorUserId: actor.id,
        targetType: 'workspace_invitation',
        targetId: existing.id,
        requestId,
      },
      tx,
    );
  });
}

export async function redeemWorkspaceInvitation(
  deps: InvitationHelperDeps,
  where: Prisma.WorkspaceInvitationWhereUniqueInput,
  session: AuthenticatedSessionContext,
  requestId: string | null,
): Promise<SessionStateDto> {
  const invitation = await deps.prisma.workspaceInvitation.findUnique({
    where,
    include: { tenant: true },
  });

  if (!invitation) {
    throw new NotFoundException({
      code: AuthErrorCode.InvitationNotFound,
      message: 'Workspace invitation not found.',
    });
  }

  const now = new Date();
  if (
    invitation.tenant.status !== 'active' ||
    invitation.status !== 'pending' ||
    invitation.expiresAt.getTime() <= now.getTime()
  ) {
    throw new GoneException({
      code: AuthErrorCode.InvitationExpiredOrInactive,
      message: 'This workspace invitation has expired or is no longer active.',
    });
  }

  const callerEmail = normalizeInvitationEmail(session.user.email);
  if (callerEmail !== invitation.email) {
    await deps.auditService.record({
      action: AuditAction.MemberInvitationRejected,
      outcome: 'denied',
      tenantId: invitation.tenantId,
      actorUserId: session.user.id,
      targetType: 'workspace_invitation',
      targetId: invitation.id,
      requestId,
      metadata: { reason: 'email_mismatch' },
    });
    throw new ForbiddenException({
      code: AuthErrorCode.InvitationEmailMismatch,
      message:
        'Please sign in with the exact Google account email address that received this invitation.',
    });
  }

  return deps.prisma.$transaction(async (tx) => {
    const claimed = await tx.workspaceInvitation.updateMany({
      where: { id: invitation.id, status: 'pending', expiresAt: { gt: now } },
      data: { status: 'accepted', acceptedAt: now, acceptedByUserId: session.user.id },
    });

    if (claimed.count === 0) {
      throw new GoneException({
        code: AuthErrorCode.InvitationExpiredOrInactive,
        message: 'This workspace invitation has expired or was already accepted.',
      });
    }

    const existingMembership = await tx.tenantMember.findUnique({
      where: { tenantId_userId: { tenantId: invitation.tenantId, userId: session.user.id } },
    });

    if (existingMembership) {
      if (existingMembership.status !== 'active') {
        await tx.tenantMember.update({
          where: { id: existingMembership.id },
          data: { status: 'active', role: invitation.role },
        });
      }
    } else {
      await tx.tenantMember.create({
        data: {
          tenantId: invitation.tenantId,
          userId: session.user.id,
          role: invitation.role,
          status: 'active',
        },
      });
    }

    await deps.sessionsService.setActiveWorkspace(session.sessionId, invitation.tenantId, tx);

    await deps.auditService.record(
      {
        action: AuditAction.MemberInvitationAccepted,
        outcome: 'success',
        tenantId: invitation.tenantId,
        actorUserId: session.user.id,
        targetType: 'workspace_invitation',
        targetId: invitation.id,
        requestId,
        metadata: { role: invitation.role },
      },
      tx,
    );

    const workspaces = await deps.listActiveWorkspaces(session.user.id, tx);
    const activeWorkspace = workspaces.find((ws) => ws.id === invitation.tenantId) ?? null;

    return { user: session.user, activeWorkspace, workspaces };
  });
}
