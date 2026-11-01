import {
  ConflictException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthErrorCode, TenantRole } from '@repix/contracts';
import type {
  AuthUserDto,
  CreatedWorkspaceInvitationDto,
  PendingUserInvitationListResponseDto,
  SessionStateDto,
  TenantRole as TenantRoleType,
  WorkspaceInvitationDto,
  WorkspaceInvitationListResponseDto,
  WorkspaceMemberDto,
  WorkspaceMemberListResponseDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import { generateOpaqueToken, hashOpaqueToken } from '../../common/crypto/crypto.util.js';
import type { AuthenticatedSessionContext } from '../../common/decorators/auth.decorators.js';
import { MAIL_SENDER } from '../../common/mail/mail-sender.interface.js';
import type { MailSender } from '../../common/mail/mail-sender.interface.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Env } from '../../config/env.validation.js';
import type { Prisma, TenantMember } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { SessionsService } from '../auth/sessions.service.js';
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

@Injectable()
export class MembershipsService {
  private readonly webAppUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly sessionsService: SessionsService,
    @Inject(MAIL_SENDER) private readonly mailSender: MailSender,
    configService: ConfigService<Env, true>,
  ) {
    this.webAppUrl = configService.get('WEB_APP_URL', { infer: true });
  }

  async createOwnerMembership(
    params: { tenantId: string; userId: string },
    tx?: Prisma.TransactionClient,
  ): Promise<TenantMember> {
    const client = tx ?? this.prisma;
    return client.tenantMember.create({
      data: {
        tenantId: params.tenantId,
        userId: params.userId,
        role: 'owner',
        status: 'active',
      },
    });
  }

  async listActiveWorkspaceSummariesForUser(
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<WorkspaceSummaryDto[]> {
    const client = tx ?? this.prisma;
    const rows = await client.tenantMember.findMany({
      where: {
        userId,
        status: 'active',
        tenant: {
          status: 'active',
        },
      },
      include: {
        tenant: true,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    return rows.map((row) => ({
      id: row.tenant.id,
      name: row.tenant.name,
      slug: row.tenant.slug,
      defaultLanguage: row.tenant.defaultLanguage,
      timezone: row.tenant.timezone,
      role: row.role,
    }));
  }

  async listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberListResponseDto> {
    const rows = await this.prisma.tenantMember.findMany({
      where: {
        tenantId: workspaceId,
        status: 'active',
      },
      include: {
        user: true,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    const items: WorkspaceMemberDto[] = rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      email: row.user.email,
      fullName: row.user.fullName,
      avatarUrl: row.user.avatarUrl,
      role: row.role,
      joinedAt: row.createdAt.toISOString(),
    }));

    return { items };
  }

  async hasTeammateOrPendingInvitation(workspaceId: string): Promise<boolean> {
    const [activeMembers, pendingInvitations] = await Promise.all([
      this.prisma.tenantMember.count({ where: { tenantId: workspaceId, status: 'active' } }),
      this.prisma.workspaceInvitation.count({
        where: { tenantId: workspaceId, status: 'pending', expiresAt: { gt: new Date() } },
      }),
    ]);
    return activeMembers > 1 || pendingInvitations > 0;
  }

  async listPendingWorkspaceInvitations(
    workspaceId: string,
  ): Promise<WorkspaceInvitationListResponseDto> {
    const now = new Date();
    const rows = await this.prisma.workspaceInvitation.findMany({
      where: {
        tenantId: workspaceId,
        status: 'pending',
        expiresAt: { gt: now },
      },
      include: {
        invitedByUser: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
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

  async createInvitation(params: {
    workspace: WorkspaceSummaryDto;
    actor: AuthUserDto;
    dto: CreateWorkspaceInvitationDto;
    requestId: string | null;
  }): Promise<CreatedWorkspaceInvitationDto> {
    const { workspace, actor, dto, requestId } = params;

    if (!canRoleManageTargetRole(workspace.role, dto.role)) {
      await this.auditService.record({
        action: AuditAction.WorkspaceRoleDenied,
        outcome: 'denied',
        tenantId: workspace.id,
        actorUserId: actor.id,
        targetType: 'workspace_invitation',
        requestId,
        metadata: {
          actualRole: workspace.role,
          requestedInviteRole: dto.role,
        },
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

    const created = await this.prisma.$transaction(async (tx) => {
      const existingMember = await tx.tenantMember.findFirst({
        where: {
          tenantId: workspace.id,
          status: 'active',
          user: {
            email,
          },
        },
      });

      if (existingMember) {
        throw new ConflictException({
          code: AuthErrorCode.MemberAlreadyActive,
          message: 'This user is already an active member of the workspace.',
        });
      }

      await tx.workspaceInvitation.updateMany({
        where: {
          tenantId: workspace.id,
          email,
          status: 'pending',
        },
        data: {
          status: 'revoked',
          revokedAt: now,
        },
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
        include: {
          invitedByUser: true,
        },
      });

      await this.auditService.record(
        {
          action: AuditAction.MemberInvited,
          outcome: 'success',
          tenantId: workspace.id,
          actorUserId: actor.id,
          targetType: 'workspace_invitation',
          targetId: invitation.id,
          requestId,
          metadata: {
            role: invitation.role,
          },
        },
        tx,
      );

      return invitation;
    });

    const inviteUrlObj = new URL('/invitations/accept', this.webAppUrl);
    inviteUrlObj.searchParams.set('token', rawToken);
    const inviteUrl = inviteUrlObj.toString();

    await this.mailSender.sendWorkspaceInvitationEmail({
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

  async revokeWorkspaceInvitation(params: {
    workspace: WorkspaceSummaryDto;
    actor: AuthUserDto;
    invitationId: string;
    requestId: string | null;
  }): Promise<void> {
    const { workspace, actor, invitationId, requestId } = params;

    const existing = await this.prisma.workspaceInvitation.findFirst({
      where: {
        id: invitationId,
        tenantId: workspace.id,
      },
    });

    if (!existing || existing.status !== 'pending') {
      throw new NotFoundException({
        code: AuthErrorCode.InvitationNotFound,
        message: 'Pending invitation not found.',
      });
    }

    if (!canRoleManageTargetRole(workspace.role, existing.role)) {
      await this.auditService.record({
        action: AuditAction.WorkspaceRoleDenied,
        outcome: 'denied',
        tenantId: workspace.id,
        actorUserId: actor.id,
        targetType: 'workspace_invitation',
        targetId: existing.id,
        requestId,
        metadata: {
          actualRole: workspace.role,
          targetInvitationRole: existing.role,
        },
      });
      throw new ForbiddenException({
        code: AuthErrorCode.InsufficientRole,
        message: 'Admins cannot revoke Owner invitations.',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.workspaceInvitation.update({
        where: { id: existing.id },
        data: {
          status: 'revoked',
          revokedAt: new Date(),
        },
      });

      await this.auditService.record(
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

  async listMyPendingInvitations(user: AuthUserDto): Promise<PendingUserInvitationListResponseDto> {
    const email = normalizeInvitationEmail(user.email);
    const now = new Date();
    const rows = await this.prisma.workspaceInvitation.findMany({
      where: {
        email,
        status: 'pending',
        expiresAt: { gt: now },
        tenant: {
          status: 'active',
        },
      },
      include: {
        tenant: true,
        invitedByUser: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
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

  async acceptInvitationByToken(
    session: AuthenticatedSessionContext,
    rawToken: string,
    requestId: string | null,
  ): Promise<SessionStateDto> {
    const tokenHash = hashOpaqueToken(rawToken);
    return this.redeemInvitation({ tokenHash }, session, requestId);
  }

  async acceptInvitationById(
    session: AuthenticatedSessionContext,
    invitationId: string,
    requestId: string | null,
  ): Promise<SessionStateDto> {
    return this.redeemInvitation({ id: invitationId }, session, requestId);
  }

  private async redeemInvitation(
    where: Prisma.WorkspaceInvitationWhereUniqueInput,
    session: AuthenticatedSessionContext,
    requestId: string | null,
  ): Promise<SessionStateDto> {
    const invitation = await this.prisma.workspaceInvitation.findUnique({
      where,
      include: {
        tenant: true,
      },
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
      await this.auditService.record({
        action: AuditAction.MemberInvitationRejected,
        outcome: 'denied',
        tenantId: invitation.tenantId,
        actorUserId: session.user.id,
        targetType: 'workspace_invitation',
        targetId: invitation.id,
        requestId,
        metadata: {
          reason: 'email_mismatch',
        },
      });
      throw new ForbiddenException({
        code: AuthErrorCode.InvitationEmailMismatch,
        message:
          'Please sign in with the exact Google account email address that received this invitation.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.workspaceInvitation.updateMany({
        where: {
          id: invitation.id,
          status: 'pending',
          expiresAt: { gt: now },
        },
        data: {
          status: 'accepted',
          acceptedAt: now,
          acceptedByUserId: session.user.id,
        },
      });

      if (claimed.count === 0) {
        throw new GoneException({
          code: AuthErrorCode.InvitationExpiredOrInactive,
          message: 'This workspace invitation has expired or was already accepted.',
        });
      }

      const existingMembership = await tx.tenantMember.findUnique({
        where: {
          tenantId_userId: {
            tenantId: invitation.tenantId,
            userId: session.user.id,
          },
        },
      });

      if (existingMembership) {
        if (existingMembership.status !== 'active') {
          await tx.tenantMember.update({
            where: { id: existingMembership.id },
            data: {
              status: 'active',
              role: invitation.role,
            },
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

      await this.sessionsService.setActiveWorkspace(session.sessionId, invitation.tenantId, tx);

      await this.auditService.record(
        {
          action: AuditAction.MemberInvitationAccepted,
          outcome: 'success',
          tenantId: invitation.tenantId,
          actorUserId: session.user.id,
          targetType: 'workspace_invitation',
          targetId: invitation.id,
          requestId,
          metadata: {
            role: invitation.role,
          },
        },
        tx,
      );

      const workspaces = await this.listActiveWorkspaceSummariesForUser(session.user.id, tx);
      const activeWorkspace = workspaces.find((ws) => ws.id === invitation.tenantId) ?? null;

      return {
        user: session.user,
        activeWorkspace,
        workspaces,
      };
    });
  }

  async updateMemberRole(params: {
    workspace: WorkspaceSummaryDto;
    actor: AuthUserDto;
    memberId: string;
    newRole: TenantRoleType;
    requestId: string | null;
  }): Promise<WorkspaceMemberDto> {
    const { workspace, actor, memberId, newRole, requestId } = params;

    const existing = await this.prisma.tenantMember.findFirst({
      where: {
        id: memberId,
        tenantId: workspace.id,
        status: 'active',
      },
      include: {
        user: true,
      },
    });

    if (!existing) {
      throw new NotFoundException({
        code: AuthErrorCode.MemberNotFound,
        message: 'Workspace member not found.',
      });
    }

    if (
      !canRoleManageTargetRole(workspace.role, existing.role) ||
      !canRoleManageTargetRole(workspace.role, newRole)
    ) {
      await this.auditService.record({
        action: AuditAction.WorkspaceRoleDenied,
        outcome: 'denied',
        tenantId: workspace.id,
        actorUserId: actor.id,
        targetType: 'tenant_member',
        targetId: existing.id,
        requestId,
        metadata: {
          actualRole: workspace.role,
          targetCurrentRole: existing.role,
          requestedRole: newRole,
        },
      });
      throw new ForbiddenException({
        code: AuthErrorCode.InsufficientRole,
        message: 'Only a workspace Owner can assign or modify the Owner role.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.tenantMember.findFirst({
        where: {
          id: memberId,
          tenantId: workspace.id,
          status: 'active',
        },
      });

      if (!current) {
        throw new NotFoundException({
          code: AuthErrorCode.MemberNotFound,
          message: 'Workspace member not found.',
        });
      }

      if (current.role === TenantRole.Owner && newRole !== TenantRole.Owner) {
        const activeOwnerCount = await tx.tenantMember.count({
          where: {
            tenantId: workspace.id,
            status: 'active',
            role: TenantRole.Owner,
          },
        });
        if (activeOwnerCount <= 1) {
          throw new ConflictException({
            code: AuthErrorCode.LastWorkspaceOwner,
            message: 'Every workspace must retain at least one active Owner.',
          });
        }
      }

      const updated = await tx.tenantMember.update({
        where: { id: current.id },
        data: { role: newRole },
        include: { user: true },
      });

      await this.auditService.record(
        {
          action: AuditAction.MemberRoleUpdated,
          outcome: 'success',
          tenantId: workspace.id,
          actorUserId: actor.id,
          targetType: 'tenant_member',
          targetId: updated.id,
          requestId,
          metadata: {
            previousRole: current.role,
            newRole,
          },
        },
        tx,
      );

      return {
        id: updated.id,
        userId: updated.userId,
        email: updated.user.email,
        fullName: updated.user.fullName,
        avatarUrl: updated.user.avatarUrl,
        role: updated.role,
        joinedAt: updated.createdAt.toISOString(),
      };
    });
  }

  async revokeMember(params: {
    workspace: WorkspaceSummaryDto;
    actor: AuthUserDto;
    memberId: string;
    requestId: string | null;
  }): Promise<void> {
    const { workspace, actor, memberId, requestId } = params;

    const existing = await this.prisma.tenantMember.findFirst({
      where: {
        id: memberId,
        tenantId: workspace.id,
        status: 'active',
      },
    });

    if (!existing) {
      throw new NotFoundException({
        code: AuthErrorCode.MemberNotFound,
        message: 'Workspace member not found.',
      });
    }

    if (!canRoleManageTargetRole(workspace.role, existing.role)) {
      await this.auditService.record({
        action: AuditAction.WorkspaceRoleDenied,
        outcome: 'denied',
        tenantId: workspace.id,
        actorUserId: actor.id,
        targetType: 'tenant_member',
        targetId: existing.id,
        requestId,
        metadata: {
          actualRole: workspace.role,
          targetCurrentRole: existing.role,
        },
      });
      throw new ForbiddenException({
        code: AuthErrorCode.InsufficientRole,
        message: 'Only a workspace Owner can remove an Owner.',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      const current = await tx.tenantMember.findFirst({
        where: {
          id: memberId,
          tenantId: workspace.id,
          status: 'active',
        },
      });

      if (!current) {
        throw new NotFoundException({
          code: AuthErrorCode.MemberNotFound,
          message: 'Workspace member not found.',
        });
      }

      if (current.role === TenantRole.Owner) {
        const activeOwnerCount = await tx.tenantMember.count({
          where: {
            tenantId: workspace.id,
            status: 'active',
            role: TenantRole.Owner,
          },
        });
        if (activeOwnerCount <= 1) {
          throw new ConflictException({
            code: AuthErrorCode.LastWorkspaceOwner,
            message: 'Every workspace must retain at least one active Owner.',
          });
        }
      }

      await tx.tenantMember.update({
        where: { id: current.id },
        data: { status: 'revoked' },
      });

      const remainingWorkspaces = await this.listActiveWorkspaceSummariesForUser(
        current.userId,
        tx,
      );
      const fallbackTenantId = remainingWorkspaces[0]?.id ?? null;

      await this.sessionsService.descopeActiveWorkspaceForUser(
        current.userId,
        workspace.id,
        fallbackTenantId,
        tx,
      );

      await this.auditService.record(
        {
          action: AuditAction.MemberRevoked,
          outcome: 'success',
          tenantId: workspace.id,
          actorUserId: actor.id,
          targetType: 'tenant_member',
          targetId: current.id,
          requestId,
          metadata: {
            revokedUserId: current.userId,
            previousRole: current.role,
          },
        },
        tx,
      );
    });
  }
}
