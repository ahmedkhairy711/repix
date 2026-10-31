import {
  AuthErrorCode,
  TenantRole,
  type CreatedWorkspaceInvitationDto,
  type WorkspaceInvitationDto,
  type WorkspaceMemberDto,
} from '@repix/contracts';
import {
  Check,
  Clock,
  Copy,
  Crown,
  Headphones,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiClientError } from '@/lib/api-client';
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

function toTenantRole(value: string): TenantRole {
  if (value === TenantRole.Owner) {
    return TenantRole.Owner;
  }
  if (value === TenantRole.Admin) {
    return TenantRole.Admin;
  }
  return TenantRole.Agent;
}

function RoleBadge({ role, label }: { role: TenantRole; label: string }): ReactElement {
  if (role === TenantRole.Owner) {
    return (
      <Badge variant="navy">
        <Crown aria-hidden="true" className="size-3 text-purple-300" />
        <span>{label}</span>
      </Badge>
    );
  }
  if (role === TenantRole.Admin) {
    return (
      <Badge variant="secondary">
        <ShieldCheck aria-hidden="true" className="size-3 text-primary" />
        <span>{label}</span>
      </Badge>
    );
  }
  return (
    <Badge variant="info">
      <Headphones aria-hidden="true" className="size-3 text-info" />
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
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setActionError(t('requiredFieldsError'));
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
      setCreatedInvite(created);
      setInviteEmail('');
      setInvitations((prev) => {
        const filtered = prev.filter((item) => item.email.toLowerCase() !== trimmedEmail);
        return [created, ...filtered];
      });
    } catch (error: unknown) {
      setActionError(mapDomainError(error));
    } finally {
      setInviting(false);
    }
  }

  async function handleCopyInviteUrl(url: string): Promise<void> {
    try {
      await navigator.clipboard?.writeText(url);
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
      setMembers((prev) => prev.map((item) => (item.id === memberId ? updated : item)));
      if (updated.userId === currentUserId) {
        await onSessionChanged();
      }
    } catch (error: unknown) {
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
      setMembers((prev) => prev.filter((item) => item.id !== member.id));
      if (member.userId === currentUserId) {
        await onSessionChanged();
      }
    } catch (error: unknown) {
      setActionError(mapDomainError(error));
    } finally {
      setRemovingMemberId(null);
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

  return (
    <div className="space-y-5">
      {/* Page Header & Role Permission Legend Bento Card */}
      <Card className="sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <RoleBadge role={callerRole} label={t(ROLE_LABEL_KEYS[callerRole])} />
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-secondary-foreground">
              {t('teamPageTitle')}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">{t('teamPageSubtitle')}</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-border/60 bg-background/75 p-3.5">
            <RoleBadge role={TenantRole.Owner} label={t('roleOwner')} />
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {t('roleOwnerDesc')}
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-background/75 p-3.5">
            <RoleBadge role={TenantRole.Admin} label={t('roleAdmin')} />
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {t('roleAdminDesc')}
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-background/75 p-3.5">
            <RoleBadge role={TenantRole.Agent} label={t('roleAgent')} />
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {t('roleAgentDesc')}
            </p>
          </div>
        </div>
      </Card>

      {!canManageTeam ? <Alert variant="info">{t('agentReadOnlyNotice')}</Alert> : null}

      {actionError ? <Alert variant="error">{actionError}</Alert> : null}

      {loading ? (
        <Card>
          <output
            aria-live="polite"
            className="flex items-center gap-3 py-6 text-sm font-medium text-muted-foreground"
          >
            <Loader2 aria-hidden="true" className="size-5 animate-spin text-primary" />
            <span>{t('loadingTeamRoster')}</span>
          </output>
        </Card>
      ) : loadError ? (
        <Card className="space-y-4">
          <Alert variant="error">{loadError}</Alert>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw aria-hidden="true" className="size-4" />
            <span>{t('retryAction')}</span>
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Owner / Admin Invite & Pending Invitations Column */}
          {canManageTeam ? (
            <div className="space-y-5 xl:col-span-5">
              {/* Financial-Dashboard Inspired Quick-Invite Avatar Card */}
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>{t('inviteTeammateHeading')}</CardTitle>
                    <CardDescription>{t('inviteTeammateSubtitle')}</CardDescription>
                  </div>
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-sm bg-secondary text-primary">
                    <UserPlus aria-hidden="true" className="size-4" />
                  </span>
                </CardHeader>

                {/* Active Team Avatar Strip + Dashed Add Slot */}
                <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
                  {members.slice(0, 5).map((member) => (
                    <UserAvatar
                      key={member.id}
                      fullName={member.fullName}
                      avatarUrl={member.avatarUrl}
                      size="md"
                    />
                  ))}
                  <span
                    aria-hidden="true"
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-pill border border-dashed border-primary/50 bg-secondary/40 text-primary"
                  >
                    <Plus className="size-4" />
                  </span>
                </div>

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
                        <Mail aria-hidden="true" className="size-4" />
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
                    <Select
                      id="team-invite-role"
                      value={inviteRole}
                      onChange={(event) => setInviteRole(toTenantRole(event.target.value))}
                      disabled={inviting}
                    >
                      <option value={TenantRole.Agent}>{t('roleAgent')}</option>
                      <option value={TenantRole.Admin}>{t('roleAdmin')}</option>
                      {callerRole === TenantRole.Owner ? (
                        <option value={TenantRole.Owner}>{t('roleOwner')}</option>
                      ) : null}
                    </Select>
                  </div>

                  <Button type="submit" className="w-full" disabled={inviting}>
                    {inviting ? (
                      <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                    ) : (
                      <UserPlus aria-hidden="true" className="size-4" />
                    )}
                    <span>{inviting ? t('sendingInvite') : t('sendInviteButton')}</span>
                  </Button>
                </form>

                {createdInvite ? (
                  <div className="mt-4 space-y-2.5 rounded-lg border border-success/35 bg-success/10 p-3.5">
                    <p className="text-xs font-semibold text-foreground">
                      {t('inviteCreatedHeading')}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {t('inviteCreatedBody')}
                    </p>
                    <div className="flex items-center gap-2">
                      <code
                        dir="ltr"
                        className="min-w-0 flex-1 truncate rounded-xs border border-border bg-card px-2.5 py-1.5 text-xs text-foreground"
                      >
                        {createdInvite.inviteUrl}
                      </code>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void handleCopyInviteUrl(createdInvite.inviteUrl);
                        }}
                      >
                        {copiedLink ? (
                          <Check aria-hidden="true" className="size-3.5 text-success" />
                        ) : (
                          <Copy aria-hidden="true" className="size-3.5" />
                        )}
                        <span>{copiedLink ? t('copiedInviteLink') : t('copyInviteLink')}</span>
                      </Button>
                    </div>
                  </div>
                ) : null}
              </Card>

              {/* Pending Invitations Bento Card */}
              <Card>
                <CardHeader>
                  <CardTitle>{t('pendingInvitationsHeading')}</CardTitle>
                  <Badge variant="outline">{invitations.length}</Badge>
                </CardHeader>

                {invitations.length === 0 ? (
                  <div className="mt-4 rounded-lg border border-dashed border-border bg-background/60 p-4 text-xs leading-relaxed text-muted-foreground">
                    {t('emptyPendingInvitations')}
                  </div>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {invitations.map((invite) => {
                      const isRevoking = revokingInviteId === invite.id;
                      const adminBlockedOnOwnerInvite =
                        callerRole === TenantRole.Admin && invite.role === TenantRole.Owner;

                      return (
                        <InsetRowCard key={invite.id}>
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  dir="ltr"
                                  className="truncate text-sm font-semibold text-foreground"
                                >
                                  {invite.email}
                                </span>
                                <RoleBadge
                                  role={invite.role}
                                  label={t(ROLE_LABEL_KEYS[invite.role])}
                                />
                              </div>
                              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                <span>{`${t('invitedByLabel')}: ${invite.invitedByName}`}</span>
                                <span aria-hidden="true">•</span>
                                <span className="inline-flex items-center gap-1">
                                  <Clock aria-hidden="true" className="size-3" />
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
                                <Trash2 aria-hidden="true" className="size-3.5 text-error" />
                                <span>
                                  {isRevoking ? t('revokingInvite') : t('revokeInviteButton')}
                                </span>
                              </Button>
                            ) : null}
                          </div>
                        </InsetRowCard>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>
          ) : null}

          {/* Active Workspace Roster Bento Card */}
          <Card className={cn(canManageTeam ? 'xl:col-span-7' : 'xl:col-span-12')}>
            <CardHeader>
              <CardTitle>{t('activeMembersHeading')}</CardTitle>

              {/* Clerivo & EduWay Inspired Segmented Role Filter Pills with Counts */}
              <div className="flex flex-wrap items-center gap-1.5">
                {roleFilterOptions.map((option) => {
                  const isActive = roleFilter === option.key;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setRoleFilter(option.key)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-xs font-medium transition-colors',
                        isActive
                          ? 'bg-navy-950 text-white'
                          : 'border border-border/70 bg-background/80 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span>{option.label}</span>
                      <span
                        className={cn(
                          'rounded-pill px-1.5 py-0.5 text-xs font-semibold tabular-nums',
                          isActive
                            ? 'bg-purple-500/35 text-lavender-100'
                            : 'bg-secondary text-secondary-foreground',
                        )}
                      >
                        {option.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </CardHeader>

            <div className="mt-5 space-y-2.5">
              {filteredMembers.map((member) => {
                const isSelf = member.userId === currentUserId;
                const isSoleOwner = member.role === TenantRole.Owner && ownerCount <= 1;
                const canEditThisMember =
                  canManageTeam &&
                  !(callerRole === TenantRole.Admin && member.role === TenantRole.Owner);
                const isUpdating = updatingMemberId === member.id;
                const isRemoving = removingMemberId === member.id;

                return (
                  <InsetRowCard key={member.id}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <UserAvatar
                          fullName={member.fullName}
                          avatarUrl={member.avatarUrl}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-secondary-foreground">
                              {member.fullName}
                            </span>
                            {isSelf ? <Badge variant="primary">{t('youBadge')}</Badge> : null}
                          </div>
                          <p className="truncate text-xs text-muted-foreground" dir="ltr">
                            {member.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canEditThisMember ? (
                          <>
                            <Select
                              aria-label={`${t('memberRoleAriaLabel')} ${member.fullName}`}
                              value={member.role}
                              title={isSoleOwner ? t('soleOwnerProtectedHint') : undefined}
                              disabled={isSoleOwner || isUpdating || isRemoving}
                              onChange={(event) => {
                                void handleRoleChange(member.id, toTenantRole(event.target.value));
                              }}
                              className="h-9 w-32 bg-card px-2.5 py-1 text-xs font-medium"
                            >
                              {callerRole === TenantRole.Owner ? (
                                <option value={TenantRole.Owner}>{t('roleOwner')}</option>
                              ) : null}
                              <option value={TenantRole.Admin}>{t('roleAdmin')}</option>
                              <option value={TenantRole.Agent}>{t('roleAgent')}</option>
                            </Select>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              title={isSoleOwner ? t('soleOwnerProtectedHint') : undefined}
                              disabled={isSoleOwner || isUpdating || isRemoving}
                              aria-label={`${t('removeMemberButton')} ${member.fullName}`}
                              onClick={() => {
                                void handleRemoveMember(member);
                              }}
                            >
                              <Trash2 aria-hidden="true" className="size-3.5 text-error" />
                              <span>
                                {isRemoving ? t('removingMember') : t('removeMemberButton')}
                              </span>
                            </Button>
                          </>
                        ) : (
                          <RoleBadge role={member.role} label={t(ROLE_LABEL_KEYS[member.role])} />
                        )}
                      </div>
                    </div>
                  </InsetRowCard>
                );
              })}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
