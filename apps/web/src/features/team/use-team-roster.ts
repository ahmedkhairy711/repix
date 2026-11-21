import {
  AuthErrorCode,
  TenantRole,
  type CreatedWorkspaceInvitationDto,
  type WorkspaceInvitationDto,
  type WorkspaceMemberDto,
} from '@repix/contracts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import { isValidEmail } from '@/lib/validation';
import { teamApi } from './team-api';

export type RoleFilter = 'all' | TenantRole;

interface UseTeamRosterOptions {
  workspaceId: string;
  callerRole: TenantRole;
  currentUserId: string;
  onSessionChanged: () => Promise<void>;
}

export function useTeamRoster({
  workspaceId,
  callerRole,
  currentUserId,
  onSessionChanged,
}: UseTeamRosterOptions) {
  const { t } = useLocale();
  const canManageTeam = callerRole === TenantRole.Owner || callerRole === TenantRole.Admin;

  const [members, setMembers] = useState<WorkspaceMemberDto[]>([]);
  const [invitations, setInvitations] = useState<WorkspaceInvitationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const [inviting, setInviting] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<CreatedWorkspaceInvitationDto | null>(null);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);
  const [memberPendingRemoval, setMemberPendingRemoval] = useState<WorkspaceMemberDto | null>(null);
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null);

  const mapDomainError = useCallback(
    (error: unknown): string => {
      if (error instanceof ApiClientError) {
        switch (error.code) {
          case AuthErrorCode.MemberAlreadyActive:
            return t('memberAlreadyActiveError');
          case AuthErrorCode.LastWorkspaceOwner:
            return t('lastWorkspaceOwnerError');
          case AuthErrorCode.InsufficientRole:
            return t('insufficientRoleError');
          case AuthErrorCode.RateLimited:
            return t('rateLimitedError');
          default:
            return error.message;
        }
      }
      return t('genericError');
    },
    [t],
  );

  useEffect(() => {
    const controller = new AbortController();
    async function loadInitialRoster(): Promise<void> {
      try {
        if (canManageTeam) {
          const [membersRes, invitesRes] = await Promise.all([
            teamApi.listMembers(workspaceId, controller.signal),
            teamApi.listWorkspaceInvitations(workspaceId, controller.signal),
          ]);
          if (!controller.signal.aborted) {
            setMembers(membersRes.items);
            setInvitations(invitesRes.items);
            setLoadError(null);
          }
        } else {
          const membersRes = await teamApi.listMembers(workspaceId, controller.signal);
          if (!controller.signal.aborted) {
            setMembers(membersRes.items);
            setInvitations([]);
            setLoadError(null);
          }
        }
      } catch (error: unknown) {
        if (!controller.signal.aborted) {
          setLoadError(mapDomainError(error));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void loadInitialRoster();
    return () => controller.abort();
  }, [workspaceId, canManageTeam, mapDomainError]);

  const ownerCount = useMemo(
    () => members.filter((item) => item.role === TenantRole.Owner).length,
    [members],
  );

  const roleCounts = useMemo(
    () => ({
      all: members.length,
      [TenantRole.Owner]: ownerCount,
      [TenantRole.Admin]: members.filter((item) => item.role === TenantRole.Admin).length,
      [TenantRole.Agent]: members.filter((item) => item.role === TenantRole.Agent).length,
    }),
    [members, ownerCount],
  );

  const filteredMembers = useMemo(
    () => (roleFilter === 'all' ? members : members.filter((member) => member.role === roleFilter)),
    [members, roleFilter],
  );

  const inviteMember = useCallback(
    async (rawEmail: string, role: TenantRole): Promise<boolean> => {
      const trimmedEmail = rawEmail.trim().toLowerCase();
      if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
        haptic('error');
        setActionError(t(trimmedEmail ? 'errorInvalidEmail' : 'requiredFieldsError'));
        return false;
      }
      setActionError(null);
      setCreatedInvite(null);
      setInviting(true);
      try {
        const created = await teamApi.createInvitation(workspaceId, { email: trimmedEmail, role });
        haptic('success');
        setCreatedInvite(created);
        setInvitations((prev) => [
          created,
          ...prev.filter((item) => item.email.toLowerCase() !== trimmedEmail),
        ]);
        return true;
      } catch (error: unknown) {
        haptic('error');
        setActionError(mapDomainError(error));
        return false;
      } finally {
        setInviting(false);
      }
    },
    [mapDomainError, t, workspaceId],
  );

  const revokeInvitation = useCallback(
    async (invitationId: string): Promise<void> => {
      setActionError(null);
      setRevokingInviteId(invitationId);
      try {
        await teamApi.revokeInvitation(workspaceId, invitationId);
        setInvitations((prev) => prev.filter((item) => item.id !== invitationId));
        if (createdInvite?.id === invitationId) {
          setCreatedInvite(null);
        }
      } catch (error: unknown) {
        haptic('error');
        setActionError(mapDomainError(error));
      } finally {
        setRevokingInviteId(null);
      }
    },
    [createdInvite, mapDomainError, workspaceId],
  );

  const changeMemberRole = useCallback(
    async (memberId: string, nextRole: TenantRole): Promise<void> => {
      setActionError(null);
      setUpdatingMemberId(memberId);
      try {
        const updated = await teamApi.updateMemberRole(workspaceId, memberId, { role: nextRole });
        haptic('success');
        setMembers((prev) => prev.map((item) => (item.id === memberId ? updated : item)));
        if (updated.userId === currentUserId) {
          await onSessionChanged();
        }
      } catch (error: unknown) {
        haptic('error');
        setActionError(mapDomainError(error));
      } finally {
        setUpdatingMemberId(null);
      }
    },
    [currentUserId, mapDomainError, onSessionChanged, workspaceId],
  );

  const removeMember = useCallback(
    async (member: WorkspaceMemberDto): Promise<void> => {
      setActionError(null);
      setRemovingMemberId(member.id);
      try {
        await teamApi.revokeMember(workspaceId, member.id);
        haptic('success');
        setMembers((prev) => prev.filter((item) => item.id !== member.id));
        if (member.userId === currentUserId) {
          await onSessionChanged();
        }
      } catch (error: unknown) {
        haptic('error');
        setActionError(mapDomainError(error));
      } finally {
        setRemovingMemberId(null);
        setMemberPendingRemoval(null);
      }
    },
    [currentUserId, mapDomainError, onSessionChanged, workspaceId],
  );

  return {
    canManageTeam,
    filteredMembers,
    invitations,
    loading,
    loadError,
    actionError,
    roleFilter,
    setRoleFilter,
    ownerCount,
    roleCounts,
    inviting,
    createdInvite,
    updatingMemberId,
    removingMemberId,
    memberPendingRemoval,
    setMemberPendingRemoval,
    revokingInviteId,
    inviteMember,
    revokeInvitation,
    changeMemberRole,
    removeMember,
  };
}
