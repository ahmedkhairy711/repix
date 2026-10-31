import type { TenantRole } from './enums.js';

/** Lifecycle states for workspace team invitations (`003-team-rbac`). */
export const InvitationStatus = {
  Pending: 'pending',
  Accepted: 'accepted',
  Revoked: 'revoked',
} as const;
export type InvitationStatus = (typeof InvitationStatus)[keyof typeof InvitationStatus];

export interface WorkspaceMemberDto {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: TenantRole;
  joinedAt: string;
}

export interface WorkspaceMemberListResponseDto {
  items: WorkspaceMemberDto[];
}

export interface UpdateWorkspaceMemberRoleInput {
  role: TenantRole;
}

export interface CreateWorkspaceInvitationInput {
  email: string;
  role: TenantRole;
}

export interface WorkspaceInvitationDto {
  id: string;
  workspaceId: string;
  email: string;
  role: TenantRole;
  status: InvitationStatus;
  invitedByName: string;
  expiresAt: string;
  createdAt: string;
}

export interface CreatedWorkspaceInvitationDto extends WorkspaceInvitationDto {
  /** One-time shareable acceptance URL returned ONLY on creation (`201`). */
  inviteUrl: string;
}

export interface WorkspaceInvitationListResponseDto {
  items: WorkspaceInvitationDto[];
}

export interface PendingUserInvitationDto {
  id: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  email: string;
  role: TenantRole;
  invitedByName: string;
  expiresAt: string;
}

export interface PendingUserInvitationListResponseDto {
  items: PendingUserInvitationDto[];
}

export interface AcceptInvitationByTokenInput {
  token: string;
}
