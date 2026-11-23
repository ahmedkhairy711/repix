import type { TenantRole } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { RestartIcon, UsersGroupRoundedIcon } from '@/components/ui/icons';
import { useAuth } from '@/features/auth/auth-provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import { TeamInvitationsPanel } from './team-invitations-panel';
import { TeamMembersCard } from './team-members-card';
import { TeamPermissionsMatrix } from './team-permissions-matrix';
import { useTeamRoster } from './use-team-roster';

export function TeamPage(): ReactElement | null {
  const { session, refreshSession } = useAuth();
  const [retrySeed, setRetrySeed] = useState(0);
  const activeWorkspace = session?.activeWorkspace;
  if (!session || !activeWorkspace) {
    return null;
  }

  return (
    <TeamWorkspaceContent
      key={`${activeWorkspace.id}:${String(retrySeed)}`}
      workspaceId={activeWorkspace.id}
      workspaceName={activeWorkspace.name}
      maxMembers={activeWorkspace.entitlements?.maxMembers}
      callerRole={activeWorkspace.role}
      currentUserId={session.user.id}
      onSessionChanged={refreshSession}
      onRetry={() => setRetrySeed((prev) => prev + 1)}
    />
  );
}

interface TeamWorkspaceContentProps {
  workspaceId: string;
  workspaceName: string;
  maxMembers?: number | undefined;
  callerRole: TenantRole;
  currentUserId: string;
  onSessionChanged: () => Promise<void>;
  onRetry: () => void;
}

function TeamWorkspaceContent({
  workspaceId,
  workspaceName,
  maxMembers,
  callerRole,
  currentUserId,
  onSessionChanged,
  onRetry,
}: TeamWorkspaceContentProps): ReactElement {
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';
  const roster = useTeamRoster({ workspaceId, callerRole, currentUserId, onSessionChanged });

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3 px-1 pt-2 pb-2 text-start">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {t('teamPageTitle')}
          </h1>
          <p className="mt-2 text-base text-muted-foreground">{t('teamPageSubtitle')}</p>
        </div>
        {maxMembers ? (
          <Badge variant="outline" className="mt-1">
            <UsersGroupRoundedIcon aria-hidden="true" className="size-3.5" />
            <span>
              {String(roster.roleCounts.all)} / {String(maxMembers)}{' '}
              {isAr ? 'أعضاء في الباقة' : 'team seats'}
            </span>
          </Badge>
        ) : null}
      </header>

      <TeamPermissionsMatrix />

      {!roster.canManageTeam ? <Alert variant="info">{t('agentReadOnlyNotice')}</Alert> : null}
      {roster.actionError ? <Alert variant="error">{roster.actionError}</Alert> : null}

      {roster.loading ? (
        <Card>
          <output aria-live="polite" className="sr-only">
            {t('loadingTeamRoster')}
          </output>
          <div aria-hidden="true" className="space-y-3">
            <div className="repix-skeleton h-5 w-32" />
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-3 py-2">
                <div className="repix-skeleton size-9 shrink-0 rounded-pill" />
                <div className="flex-1 space-y-2">
                  <div className="repix-skeleton h-3.5 w-40 max-w-full" />
                  <div className="repix-skeleton h-3 w-56 max-w-full" />
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : roster.loadError ? (
        <Card className="space-y-4">
          <Alert variant="error">{roster.loadError}</Alert>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
            <span>{t('retryAction')}</span>
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-3 lg:gap-4 xl:grid-cols-12">
          <TeamMembersCard
            callerRole={callerRole}
            currentUserId={currentUserId}
            canManageTeam={roster.canManageTeam}
            members={roster.filteredMembers}
            ownerCount={roster.ownerCount}
            roleFilter={roster.roleFilter}
            roleCounts={roster.roleCounts}
            updatingMemberId={roster.updatingMemberId}
            removingMemberId={roster.removingMemberId}
            onRoleFilterChange={roster.setRoleFilter}
            onRoleChange={(id, role) => void roster.changeMemberRole(id, role)}
            onRequestRemove={roster.setMemberPendingRemoval}
          />

          {roster.canManageTeam ? (
            <TeamInvitationsPanel
              callerRole={callerRole}
              workspaceName={workspaceName}
              invitations={roster.invitations}
              inviting={roster.inviting}
              createdInvite={roster.createdInvite}
              revokingInviteId={roster.revokingInviteId}
              onInvite={roster.inviteMember}
              onRevoke={(id) => void roster.revokeInvitation(id)}
            />
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={roster.memberPendingRemoval !== null}
        title={t('removeMemberConfirmTitle')}
        description={t('removeMemberConfirmBody')}
        confirmLabel={roster.removingMemberId ? t('removingMember') : t('removeMemberButton')}
        cancelLabel={t('cancelAction')}
        busy={roster.removingMemberId !== null}
        onCancel={() => roster.setMemberPendingRemoval(null)}
        onConfirm={() => {
          if (roster.memberPendingRemoval) {
            void roster.removeMember(roster.memberPendingRemoval);
          }
        }}
      />
    </div>
  );
}
