import {
  AuthErrorCode,
  TenantRole,
  type CreatedWorkspaceInvitationDto,
  type WorkspaceInvitationDto,
  type WorkspaceMemberDto,
} from '@repix/contracts';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactElement,
} from 'react';
import { Alert } from '@/components/ui/alert';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle, InsetRowCard } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  CheckIcon,
  ClockCircleIcon,
  CopyIcon,
  CrownIcon,
  HeadphonesRoundIcon,
  LetterIcon,
  RestartIcon,
  ShieldUserIcon,
  TrashBinMinimalisticIcon,
  UserPlusIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Listbox } from '@/components/ui/listbox';
import { LtrLine } from '@/components/ui/ltr-line';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { isValidEmail } from '@/lib/validation';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { teamApi } from './team-api';

type RoleFilter = 'all' | TenantRole;

const ROLE_LABEL_KEYS: Record<TenantRole, MessageKey> = {
  [TenantRole.Owner]: 'roleOwner',
  [TenantRole.Admin]: 'roleAdmin',
  [TenantRole.Agent]: 'roleAgent',
};

function RoleBadge({ role, label }: { role: TenantRole; label: string }): ReactElement {
  if (role === TenantRole.Owner) {
    return (
      <Badge variant="navy">
        <CrownIcon aria-hidden="true" className="size-3.5 text-purple-300" />
        <span>{label}</span>
      </Badge>
    );
  }
  if (role === TenantRole.Admin) {
    return (
      <Badge variant="secondary">
        <ShieldUserIcon aria-hidden="true" className="size-3.5 text-primary" />
        <span>{label}</span>
      </Badge>
    );
  }
  return (
    <Badge variant="info">
      <HeadphonesRoundIcon aria-hidden="true" className="size-3.5 text-info" />
      <span>{label}</span>
    </Badge>
  );
}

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
      callerRole={activeWorkspace.role}
      currentUserId={session.user.id}
      onSessionChanged={refreshSession}
      onRetry={() => setRetrySeed((prev) => prev + 1)}
    />
  );
}

interface TeamWorkspaceContentProps {
  workspaceId: string;
  callerRole: TenantRole;
  currentUserId: string;
  onSessionChanged: () => Promise<void>;
  onRetry: () => void;
}

function TeamWorkspaceContent({
  workspaceId,
  callerRole,
  currentUserId,
  onSessionChanged,
  onRetry,
}: TeamWorkspaceContentProps): ReactElement {
  const { locale, t } = useLocale();
  const canManageTeam = callerRole === TenantRole.Owner || callerRole === TenantRole.Admin;

  const [members, setMembers] = useState<WorkspaceMemberDto[]>([]);
  const [invitations, setInvitations] = useState<WorkspaceInvitationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TenantRole>(TenantRole.Agent);
  const [inviting, setInviting] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<CreatedWorkspaceInvitationDto | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Per-row mutation states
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

    return () => {
      controller.abort();
    };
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

  async function handleInviteSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    const trimmedEmail = inviteEmail.trim().toLowerCase();
    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      haptic('error');
      setActionError(t(trimmedEmail ? 'errorInvalidEmail' : 'requiredFieldsError'));
      return;
    }

    setActionError(null);
    setCreatedInvite(null);
    setCopiedLink(false);
    setInviting(true);
    try {
      const created = await teamApi.createInvitation(workspaceId, {
        email: trimmedEmail,
        role: inviteRole,
      });
      haptic('success');
      setCreatedInvite(created);
      setInviteEmail('');
      setInvitations((prev) => {
        const filtered = prev.filter((item) => item.email.toLowerCase() !== trimmedEmail);
        return [created, ...filtered];
      });
    } catch (error: unknown) {
      haptic('error');
      setActionError(mapDomainError(error));
    } finally {
      setInviting(false);
    }
  }

  async function handleCopyInviteUrl(url: string): Promise<void> {
    try {
      await navigator.clipboard?.writeText(url);
      haptic('success');
      setCopiedLink(true);
    } catch {
      setCopiedLink(false);
    }
  }

  async function handleRevokeInvitation(invitationId: string): Promise<void> {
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
  }

  async function handleRoleChange(memberId: string, nextRole: TenantRole): Promise<void> {
    setActionError(null);
    setUpdatingMemberId(memberId);
    try {
      const updated = await teamApi.updateMemberRole(workspaceId, memberId, {
        role: nextRole,
      });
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
  }

  async function handleRemoveMember(member: WorkspaceMemberDto): Promise<void> {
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
  }

  function formatExpiryDate(isoDate: string): string {
    try {
      return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
        month: 'short',
        day: 'numeric',
      }).format(new Date(isoDate));
    } catch {
      return isoDate.slice(0, 10);
    }
  }

  const roleFilterOptions: { key: RoleFilter; label: string; count: number }[] = [
    { key: 'all', label: t('filterAllRoles'), count: roleCounts.all },
    { key: TenantRole.Owner, label: t('roleOwner'), count: roleCounts[TenantRole.Owner] },
    { key: TenantRole.Admin, label: t('roleAdmin'), count: roleCounts[TenantRole.Admin] },
    { key: TenantRole.Agent, label: t('roleAgent'), count: roleCounts[TenantRole.Agent] },
  ];

  const memberRoleOptions = [
    ...(callerRole === TenantRole.Owner
      ? [{ value: TenantRole.Owner, label: t('roleOwner') }]
      : []),
    { value: TenantRole.Admin, label: t('roleAdmin') },
    { value: TenantRole.Agent, label: t('roleAgent') },
  ];

  const inviteRoleOptions = [
    { value: TenantRole.Agent, label: t('roleAgent'), description: t('roleAgentDesc') },
    { value: TenantRole.Admin, label: t('roleAdmin'), description: t('roleAdminDesc') },
    ...(callerRole === TenantRole.Owner
      ? [{ value: TenantRole.Owner, label: t('roleOwner'), description: t('roleOwnerDesc') }]
      : []),
  ];

  return (
    <div className="space-y-4">
      <header className="px-1 pt-2 pb-2 text-start">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          {t('teamPageTitle')}
        </h1>
        <p className="mt-2 text-base text-muted-foreground">{t('teamPageSubtitle')}</p>
      </header>

      {!canManageTeam ? <Alert variant="info">{t('agentReadOnlyNotice')}</Alert> : null}

      {actionError ? <Alert variant="error">{actionError}</Alert> : null}

      {loading ? (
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
      ) : loadError ? (
        <Card className="space-y-4">
          <Alert variant="error">{loadError}</Alert>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
            <span>{t('retryAction')}</span>
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-3 lg:gap-4 xl:grid-cols-12">
          <Card className={cn(canManageTeam ? 'xl:col-span-7' : 'xl:col-span-12')}>
            <CardHeader>
              <CardTitle>{t('activeMembersHeading')}</CardTitle>

              <div className="flex flex-wrap items-center gap-1.5">
                {roleFilterOptions.map((option) => {
                  const isActive = roleFilter === option.key;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        haptic('selection');
                        setRoleFilter(option.key);
                      }}
                      className={cn(
                        'repix-press inline-flex min-h-8 items-center gap-1.5 rounded-pill px-3 py-1 text-xs font-medium transition-colors duration-(--duration-base)',
                        isActive
                          ? 'bg-navy-950 text-white dark:bg-lavender-100 dark:text-navy-950'
                          : 'border border-border text-muted-foreground hover:border-primary/40 hover:text-foreground',
                      )}
                    >
                      <span>{option.label}</span>
                      <span className="tabular-nums opacity-80">{option.count}</span>
                    </button>
                  );
                })}
              </div>
            </CardHeader>

            {filteredMembers.length === 0 ? (
              <p className="mt-4 rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                {t('emptyRoleFilter')}
              </p>
            ) : (
              <ul className="repix-enter-list mt-4 space-y-2">
                {filteredMembers.map((member) => {
                  const isSelf = member.userId === currentUserId;
                  const isSoleOwner = member.role === TenantRole.Owner && ownerCount <= 1;
                  const canEditThisMember =
                    canManageTeam &&
                    !(callerRole === TenantRole.Admin && member.role === TenantRole.Owner);
                  const isUpdating = updatingMemberId === member.id;
                  const isRemoving = removingMemberId === member.id;

                  return (
                    <li key={member.id}>
                      <InsetRowCard>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
                            <UserAvatar
                              fullName={member.fullName}
                              avatarUrl={member.avatarUrl}
                              size="md"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-sm font-medium text-foreground">
                                  {member.fullName}
                                </span>
                                {isSelf ? (
                                  <span className="shrink-0 text-xs text-muted-foreground">
                                    {`(${t('youBadge')})`}
                                  </span>
                                ) : null}
                              </div>
                              <LtrLine className="text-xs text-muted-foreground">
                                {member.email}
                              </LtrLine>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {canEditThisMember ? (
                              <>
                                <Listbox
                                  aria-label={`${t('memberRoleAriaLabel')} ${member.fullName}`}
                                  value={member.role}
                                  size="sm"
                                  className="w-28"
                                  title={isSoleOwner ? t('soleOwnerProtectedHint') : undefined}
                                  disabled={isSoleOwner || isUpdating || isRemoving}
                                  options={memberRoleOptions}
                                  onChange={(nextRole) => {
                                    void handleRoleChange(member.id, nextRole);
                                  }}
                                />

                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  title={
                                    isSoleOwner
                                      ? t('soleOwnerProtectedHint')
                                      : t('removeMemberButton')
                                  }
                                  disabled={isSoleOwner || isUpdating || isRemoving}
                                  aria-label={`${t('removeMemberButton')} ${member.fullName}`}
                                  className="w-9 px-0"
                                  onClick={() => setMemberPendingRemoval(member)}
                                >
                                  <TrashBinMinimalisticIcon
                                    aria-hidden="true"
                                    className="repix-icon-pop size-4 text-error"
                                  />
                                </Button>
                              </>
                            ) : (
                              <RoleBadge
                                role={member.role}
                                label={t(ROLE_LABEL_KEYS[member.role])}
                              />
                            )}
                          </div>
                        </div>
                      </InsetRowCard>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {canManageTeam ? (
            <div className="space-y-3 lg:space-y-4 xl:col-span-5">
              <Card>
                <CardTitle>{t('inviteTeammateHeading')}</CardTitle>
                <CardDescription>{t('inviteTeammateSubtitle')}</CardDescription>

                <form
                  onSubmit={(event) => {
                    void handleInviteSubmit(event);
                  }}
                  noValidate
                  className="mt-4 space-y-3.5"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="team-invite-email">{t('inviteEmailLabel')}</Label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3.5 text-muted-foreground">
                        <LetterIcon aria-hidden="true" className="size-4" />
                      </span>
                      <Input
                        id="team-invite-email"
                        type="email"
                        dir="ltr"
                        required
                        value={inviteEmail}
                        onChange={(event) => setInviteEmail(event.target.value)}
                        placeholder={t('inviteEmailPlaceholder')}
                        disabled={inviting}
                        className="ps-10"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="team-invite-role">{t('inviteRoleLabel')}</Label>
                    <Listbox
                      id="team-invite-role"
                      value={inviteRole}
                      onChange={setInviteRole}
                      disabled={inviting}
                      options={inviteRoleOptions}
                    />
                  </div>

                  <Button type="submit" className="w-full" disabled={inviting}>
                    {inviting ? (
                      <Spinner />
                    ) : (
                      <UserPlusIcon aria-hidden="true" className="repix-icon-pop size-4" />
                    )}
                    <span>{inviting ? t('sendingInvite') : t('sendInviteButton')}</span>
                  </Button>
                </form>

                {createdInvite ? (
                  <div className="repix-enter mt-4 space-y-2.5 rounded-md border border-success/40 bg-success/10 p-3.5">
                    <p className="text-sm font-medium text-foreground">
                      {t('inviteCreatedHeading')}
                    </p>
                    <p className="text-sm text-muted-foreground">{t('inviteCreatedBody')}</p>
                    <div className="flex items-center gap-2">
                      <code
                        dir="ltr"
                        className="min-w-0 flex-1 truncate rounded-xs border border-border bg-card px-2.5 py-2 text-xs text-foreground"
                      >
                        {createdInvite.inviteUrl}
                      </code>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() => {
                          void handleCopyInviteUrl(createdInvite.inviteUrl);
                        }}
                      >
                        {copiedLink ? (
                          <CheckIcon
                            aria-hidden="true"
                            className="repix-icon-success size-4 text-success"
                          />
                        ) : (
                          <CopyIcon aria-hidden="true" className="size-4" />
                        )}
                        <span>{copiedLink ? t('copiedInviteLink') : t('copyInviteLink')}</span>
                      </Button>
                    </div>
                  </div>
                ) : null}
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>{t('pendingInvitationsHeading')}</CardTitle>
                  {invitations.length > 0 ? (
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {invitations.length}
                    </span>
                  ) : null}
                </CardHeader>

                {invitations.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {t('emptyPendingInvitations')}
                  </p>
                ) : (
                  <ul className="repix-enter-list mt-3 space-y-2">
                    {invitations.map((invite) => {
                      const isRevoking = revokingInviteId === invite.id;
                      const adminBlockedOnOwnerInvite =
                        callerRole === TenantRole.Admin && invite.role === TenantRole.Owner;

                      return (
                        <li key={invite.id}>
                          <InsetRowCard>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="min-w-0 flex-1 basis-44">
                                <LtrLine className="text-sm font-medium text-foreground">
                                  {invite.email}
                                </LtrLine>
                                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                                  <span>{t(ROLE_LABEL_KEYS[invite.role])}</span>
                                  <span className="inline-flex items-center gap-1">
                                    <ClockCircleIcon aria-hidden="true" className="size-3.5" />
                                    <span>{`${t('expiresLabel')}: ${formatExpiryDate(invite.expiresAt)}`}</span>
                                  </span>
                                </p>
                              </div>

                              {!adminBlockedOnOwnerInvite ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isRevoking}
                                  onClick={() => {
                                    void handleRevokeInvitation(invite.id);
                                  }}
                                >
                                  {isRevoking ? <Spinner /> : null}
                                  <span>
                                    {isRevoking ? t('revokingInvite') : t('revokeInviteButton')}
                                  </span>
                                </Button>
                              ) : null}
                            </div>
                          </InsetRowCard>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </div>
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={memberPendingRemoval !== null}
        title={t('removeMemberConfirmTitle')}
        description={t('removeMemberConfirmBody')}
        confirmLabel={removingMemberId ? t('removingMember') : t('removeMemberButton')}
        cancelLabel={t('cancelAction')}
        busy={removingMemberId !== null}
        onCancel={() => setMemberPendingRemoval(null)}
        onConfirm={() => {
          if (memberPendingRemoval) {
            void handleRemoveMember(memberPendingRemoval);
          }
        }}
      />
    </div>
  );
}
