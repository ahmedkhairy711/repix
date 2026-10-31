import type {
  AcceptInvitationByTokenInput,
  CreatedWorkspaceInvitationDto,
  CreateWorkspaceInvitationInput,
  PendingUserInvitationListResponseDto,
  SessionStateDto,
  UpdateWorkspaceMemberRoleInput,
  WorkspaceInvitationListResponseDto,
  WorkspaceMemberDto,
  WorkspaceMemberListResponseDto,
} from '@repix/contracts';
import { apiRequest, apiRequestVoid } from '@/lib/api-client';

export const teamApi = {
  listMembers(workspaceId: string, signal?: AbortSignal): Promise<WorkspaceMemberListResponseDto> {
    return apiRequest<WorkspaceMemberListResponseDto>(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/members`,
      { method: 'GET', signal },
    );
  },

  updateMemberRole(
    workspaceId: string,
    memberId: string,
    input: UpdateWorkspaceMemberRoleInput,
  ): Promise<WorkspaceMemberDto> {
    return apiRequest<WorkspaceMemberDto>(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberId)}`,
      { method: 'PATCH', body: input },
    );
  },

  revokeMember(workspaceId: string, memberId: string): Promise<void> {
    return apiRequestVoid(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberId)}`,
      { method: 'DELETE' },
    );
  },

  listWorkspaceInvitations(
    workspaceId: string,
    signal?: AbortSignal,
  ): Promise<WorkspaceInvitationListResponseDto> {
    return apiRequest<WorkspaceInvitationListResponseDto>(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/invitations`,
      { method: 'GET', signal },
    );
  },

  createInvitation(
    workspaceId: string,
    input: CreateWorkspaceInvitationInput,
  ): Promise<CreatedWorkspaceInvitationDto> {
    return apiRequest<CreatedWorkspaceInvitationDto>(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/invitations`,
      { method: 'POST', body: input },
    );
  },

  revokeInvitation(workspaceId: string, invitationId: string): Promise<void> {
    return apiRequestVoid(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/invitations/${encodeURIComponent(invitationId)}`,
      { method: 'DELETE' },
    );
  },

  listMyPendingInvitations(signal?: AbortSignal): Promise<PendingUserInvitationListResponseDto> {
    return apiRequest<PendingUserInvitationListResponseDto>('/api/v1/invitations/mine', {
      method: 'GET',
      signal,
    });
  },

  acceptInvitationByToken(input: AcceptInvitationByTokenInput): Promise<SessionStateDto> {
    return apiRequest<SessionStateDto>('/api/v1/invitations/accept', {
      method: 'POST',
      body: input,
    });
  },

  acceptInvitationById(invitationId: string): Promise<SessionStateDto> {
    return apiRequest<SessionStateDto>(
      `/api/v1/invitations/${encodeURIComponent(invitationId)}/accept`,
      { method: 'POST' },
    );
  },
};
