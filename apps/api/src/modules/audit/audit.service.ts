import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { AuditOutcome, Prisma } from '../../generated/prisma/client.js';

export const AuditAction = {
  AuthRegistered: 'auth.registered',
  AuthLoginSucceeded: 'auth.login_succeeded',
  AuthLoginFailed: 'auth.login_failed',
  AuthLoggedOut: 'auth.logged_out',
  AuthGoogleRegistered: 'auth.google_register',
  AuthGoogleLoginSucceeded: 'auth.google_login',
  AuthGoogleCallbackRejected: 'auth.google_callback_rejected',
  WorkspaceCreated: 'workspace.created',
  WorkspaceSwitched: 'workspace.switched',
  WorkspaceAccessDenied: 'workspace.access_denied',
  WorkspaceRoleDenied: 'workspace.role_denied',
  MemberInvited: 'member.invited',
  MemberInvitationRevoked: 'member.invitation_revoked',
  MemberInvitationAccepted: 'member.invitation_accepted',
  MemberInvitationRejected: 'member.invitation_rejected',
  MemberRoleUpdated: 'member.role_updated',
  MemberRevoked: 'member.revoked',
  BusinessProfileUpdated: 'business_profile.updated',
  BusinessHoursUpdated: 'business_profile.hours_updated',
  ChannelConnected: 'channel.connected',
  ChannelDisconnected: 'channel.disconnected',
  WebhookEventReplayed: 'webhook_event.replayed',
  KnowledgeEntryApproved: 'knowledge_entry.approved',
  KnowledgeEntryArchived: 'knowledge_entry.archived',
  KnowledgeEntryRestored: 'knowledge_entry.restored',
  AiConfigUpdated: 'ai_config.updated',
  AiConfigKeyRotated: 'ai_config.key_rotated',
  AiConfigKeyRemoved: 'ai_config.key_removed',
  AiConfigConnectionTested: 'ai_config.connection_tested',
  ExternalSystemCreated: 'external_system.created',
  ExternalSystemUpdated: 'external_system.updated',
  ExternalSystemSecretsRotated: 'external_system.secrets_rotated',
  ExternalSystemHandshakeTested: 'external_system.handshake_tested',
  ActionDefinitionCreated: 'action_definition.created',
  ActionDefinitionUpdated: 'action_definition.updated',
  ActionDefinitionDeleted: 'action_definition.deleted',
  ActionDefinitionOpenApiImported: 'action_definition.openapi_imported',
  PolicyRuleCreated: 'policy_rule.created',
  PolicyRuleDeleted: 'policy_rule.deleted',
  ApprovalRequested: 'approval.requested',
  ApprovalApproved: 'approval.approved',
  ApprovalRejected: 'approval.rejected',
  PlatformTenantUpdated: 'platform.tenant_updated',
  PlatformAdminDenied: 'platform.admin_denied',
} as const;
export type AuditAction = (typeof AuditAction)[keyof typeof AuditAction];

export interface RecordAuditParams {
  action: AuditAction;
  outcome: AuditOutcome;
  tenantId?: string | null;
  actorUserId?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  requestId?: string | null;
  metadata?: Prisma.InputJsonValue;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(params: RecordAuditParams, tx?: Prisma.TransactionClient): Promise<void> {
    const client = tx ?? this.prisma;
    await client.auditLog.create({
      data: {
        action: params.action,
        outcome: params.outcome,
        tenantId: params.tenantId ?? null,
        actorUserId: params.actorUserId ?? null,
        targetType: params.targetType ?? null,
        targetId: params.targetId ?? null,
        requestId: params.requestId ?? null,
        ...(params.metadata !== undefined ? { metadata: params.metadata } : {}),
      },
    });
  }
}
