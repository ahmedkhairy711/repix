import {
  ConflictException,
  ForbiddenException,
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
  WorkspaceInvitationListResponseDto,
  WorkspaceMemberDto,
  WorkspaceMemberListResponseDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import { hashOpaqueToken } from '../../common/crypto/crypto.util.js';
import type { AuthenticatedSessionContext } from '../../common/decorators/auth.decorators.js';
import { MAIL_SENDER } from '../../common/mail/mail-sender.interface.js';
import type { MailSender } from '../../common/mail/mail-sender.interface.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Env } from '../../config/env.validation.js';
import type { Prisma, TenantMember } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { SessionsService } from '../auth/sessions.service.js';
import { evaluateTenantSubscription } from '../tenants/tenant-entitlements.policy.js';
import type { CreateWorkspaceInvitationDto } from './dto/memberships.dto.js';
import {
  canRoleManageTargetRole,
  createWorkspaceInvitation,
  INVITATION_TTL_DAYS,
  listPendingInvitations,
  listUserPendingInvitations,
  normalizeInvitationEmail,
  redeemWorkspaceInvitation,
  revokeInvitation,
  type InvitationHelperDeps,
} from './membership-invitations.helper.js';

export { canRoleManageTargetRole, INVITATION_TTL_DAYS, normalizeInvitationEmail };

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

  private get invitationDeps(): InvitationHelperDeps {
    return {
      prisma: this.prisma,
      auditService: this.auditService,
      sessionsService: this.sessionsService,
      mailSender: this.mailSender,
      webAppUrl: this.webAppUrl,
      listActiveWorkspaces: (userId, tx) => this.listActiveWorkspaceSummariesForUser(userId, tx),
    };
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
      where: { userId, status: 'active' },
      include: { tenant: true },
      orderBy: { createdAt: 'asc' },
    });

    return rows.map((row) => {
      const sub = evaluateTenantSubscription({
        status: row.tenant.status,
        planTier: row.tenant.planTier,
        trialEndsAt: row.tenant.trialEndsAt,
        statusReason: row.tenant.statusReason,
      });
      return {
        id: row.tenant.id,
        name: row.tenant.name,
        slug: row.tenant.slug,
        defaultLanguage: row.tenant.defaultLanguage,
        timezone: row.tenant.timezone,
        role: row.role,
        status: sub.status,
        planTier: sub.planTier,
        trialEndsAt: sub.trialEndsAt,
        statusReason: sub.statusReason,
        accessState: sub.accessState,
        daysRemaining: sub.daysRemaining,
        entitlements: sub.entitlements,
      };
    });
  }

  async listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberListResponseDto> {
    const rows = await this.prisma.tenantMember.findMany({
      where: { tenantId: workspaceId, status: 'active' },
      include: { user: true },
      orderBy: { createdAt: 'asc' },
    });

    return {
      items: rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        email: row.user.email,
        fullName: row.user.fullName,
        avatarUrl: row.user.avatarUrl,
        role: row.role,
        joinedAt: row.createdAt.toISOString(),
      })),
    };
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
    return listPendingInvitations(this.prisma, workspaceId);
  }

  async createInvitation(params: {
    workspace: WorkspaceSummaryDto;
    actor: AuthUserDto;
    dto: CreateWorkspaceInvitationDto;
    requestId: string | null;
  }): Promise<CreatedWorkspaceInvitationDto> {
    return createWorkspaceInvitation(this.invitationDeps, params);
  }

  async revokeWorkspaceInvitation(params: {
    workspace: WorkspaceSummaryDto;
    actor: AuthUserDto;
    invitationId: string;
    requestId: string | null;
  }): Promise<void> {
    return revokeInvitation(this.invitationDeps, params);
  }

  async listMyPendingInvitations(user: AuthUserDto): Promise<PendingUserInvitationListResponseDto> {
    return listUserPendingInvitations(this.prisma, user);
  }

  async acceptInvitationByToken(
    session: AuthenticatedSessionContext,
    rawToken: string,
    requestId: string | null,
  ): Promise<SessionStateDto> {
    return redeemWorkspaceInvitation(
      this.invitationDeps,
      { tokenHash: hashOpaqueToken(rawToken) },
      session,
      requestId,
    );
  }

  async acceptInvitationById(
    session: AuthenticatedSessionContext,
    invitationId: string,
    requestId: string | null,
  ): Promise<SessionStateDto> {
    return redeemWorkspaceInvitation(this.invitationDeps, { id: invitationId }, session, requestId);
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
      where: { id: memberId, tenantId: workspace.id, status: 'active' },
      include: { user: true },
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
        where: { id: memberId, tenantId: workspace.id, status: 'active' },
      });

      if (!current) {
        throw new NotFoundException({
          code: AuthErrorCode.MemberNotFound,
          message: 'Workspace member not found.',
        });
      }

      if (current.role === TenantRole.Owner && newRole !== TenantRole.Owner) {
        const activeOwnerCount = await tx.tenantMember.count({
          where: { tenantId: workspace.id, status: 'active', role: TenantRole.Owner },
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
          metadata: { previousRole: current.role, newRole },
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
      where: { id: memberId, tenantId: workspace.id, status: 'active' },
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
        metadata: { actualRole: workspace.role, targetCurrentRole: existing.role },
      });
      throw new ForbiddenException({
        code: AuthErrorCode.InsufficientRole,
        message: 'Only a workspace Owner can remove an Owner.',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      const current = await tx.tenantMember.findFirst({
        where: { id: memberId, tenantId: workspace.id, status: 'active' },
      });

      if (!current) {
        throw new NotFoundException({
          code: AuthErrorCode.MemberNotFound,
          message: 'Workspace member not found.',
        });
      }

      if (current.role === TenantRole.Owner) {
        const activeOwnerCount = await tx.tenantMember.count({
          where: { tenantId: workspace.id, status: 'active', role: TenantRole.Owner },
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
          metadata: { revokedUserId: current.userId, previousRole: current.role },
        },
        tx,
      );
    });
  }
}
