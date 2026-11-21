import {
  TenantRole,
  type CreatedWorkspaceInvitationDto,
  type WorkspaceInvitationDto,
} from '@repix/contracts';
import { useState, type FormEvent, type ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle, InsetRowCard } from '@/components/ui/card';
import {
  CheckIcon,
  ClockCircleIcon,
  CopyIcon,
  LetterIcon,
  UserPlusIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Listbox } from '@/components/ui/listbox';
import { LtrLine } from '@/components/ui/ltr-line';
import { Spinner } from '@/components/ui/spinner';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import { TEAM_ROLE_LABEL_KEYS } from './team-members-card';

interface TeamInvitationsPanelProps {
  callerRole: TenantRole;
  invitations: WorkspaceInvitationDto[];
  inviting: boolean;
  createdInvite: CreatedWorkspaceInvitationDto | null;
  revokingInviteId: string | null;
  onInvite: (email: string, role: TenantRole) => Promise<boolean>;
  onRevoke: (invitationId: string) => void;
}

export function TeamInvitationsPanel({
  callerRole,
  invitations,
  inviting,
  createdInvite,
  revokingInviteId,
  onInvite,
  onRevoke,
}: TeamInvitationsPanelProps): ReactElement {
  const { locale, t } = useLocale();
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TenantRole>(TenantRole.Agent);
  const [copiedLink, setCopiedLink] = useState(false);

  const inviteRoleOptions = [
    { value: TenantRole.Agent, label: t('roleAgent'), description: t('roleAgentDesc') },
    { value: TenantRole.Admin, label: t('roleAdmin'), description: t('roleAdminDesc') },
    ...(callerRole === TenantRole.Owner
      ? [{ value: TenantRole.Owner, label: t('roleOwner'), description: t('roleOwnerDesc') }]
      : []),
  ];

  const formatExpiryDate = (isoDate: string): string => {
    try {
      return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
        month: 'short',
        day: 'numeric',
      }).format(new Date(isoDate));
    } catch {
      return isoDate.slice(0, 10);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setCopiedLink(false);
    const ok = await onInvite(inviteEmail, inviteRole);
    if (ok) {
      setInviteEmail('');
    }
  };

  const handleCopyInviteUrl = async (url: string): Promise<void> => {
    try {
      await navigator.clipboard?.writeText(url);
      haptic('success');
      setCopiedLink(true);
    } catch {
      setCopiedLink(false);
    }
  };

  return (
    <div className="space-y-3 lg:space-y-4 xl:col-span-5">
      <Card>
        <CardTitle>{t('inviteTeammateHeading')}</CardTitle>
        <CardDescription>{t('inviteTeammateSubtitle')}</CardDescription>

        <form
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
          noValidate
          className="mt-4 space-y-3.5"
        >
          <div className="space-y-1.5">
            <Label htmlFor="team-invite-email">{t('inviteEmailLabel')}</Label>
            <div className="flex h-11 w-full items-center gap-2.5 rounded-sm border border-input bg-card px-3.5 transition-[border-color,box-shadow] duration-(--duration-base) hover:border-muted-foreground/50 focus-within:border-primary has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
              <LetterIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <Input
                id="team-invite-email"
                type="email"
                dir="ltr"
                required
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
                placeholder={t('inviteEmailPlaceholder')}
                disabled={inviting}
                className="h-full min-w-0 flex-1 border-0 bg-transparent px-0 py-0 shadow-none hover:border-transparent focus:border-transparent focus:outline-none disabled:opacity-100"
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
            <p className="text-sm font-medium text-foreground">{t('inviteCreatedHeading')}</p>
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
                onClick={() => void handleCopyInviteUrl(createdInvite.inviteUrl)}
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
            <span className="text-sm text-muted-foreground tabular-nums">{invitations.length}</span>
          ) : null}
        </CardHeader>

        {invitations.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t('emptyPendingInvitations')}</p>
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
                          <span>{t(TEAM_ROLE_LABEL_KEYS[invite.role])}</span>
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
                          onClick={() => onRevoke(invite.id)}
                        >
                          {isRevoking ? <Spinner /> : null}
                          <span>{isRevoking ? t('revokingInvite') : t('revokeInviteButton')}</span>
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
  );
}
