import {
  AuthErrorCode,
  LanguageCode,
  type PendingUserInvitationDto,
  type TenantRole,
} from '@repix/contracts';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ArrowRightIcon, CheckCircleIcon, Logout2Icon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { AuthCardLayout } from '@/features/auth/auth-card-layout';
import { useAuth } from '@/features/auth/auth-provider';
import { teamApi } from '@/features/team/team-api';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { DEFAULT_WORKSPACE_TIMEZONE, getTimezoneOptions } from './timezone-options';

const ROLE_LABEL_KEYS: Record<TenantRole, MessageKey> = {
  owner: 'roleOwner',
  admin: 'roleAdmin',
  agent: 'roleAgent',
};

export function CreateWorkspacePage() {
  const { session, createWorkspace, applySession, logout } = useAuth();
  const { locale, t } = useLocale();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [defaultLanguage, setDefaultLanguage] = useState<LanguageCode>(locale);
  const [timezone, setTimezone] = useState<string>(DEFAULT_WORKSPACE_TIMEZONE);
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutDialogOpen, setSignOutDialogOpen] = useState(false);
  const [acceptingInviteId, setAcceptingInviteId] = useState<string | null>(null);
  const [pendingInvites, setPendingInvites] = useState<PendingUserInvitationDto[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const timezoneOptions = useMemo(() => getTimezoneOptions(), []);
  const hasExistingWorkspace = Boolean(session?.activeWorkspace);
  const isNameValid = name.trim().length >= 2;

  useEffect(() => {
    if (!session) {
      return undefined;
    }

    const controller = new AbortController();
    async function loadPendingInvitations(): Promise<void> {
      try {
        const res = await teamApi.listMyPendingInvitations(controller.signal);
        if (!controller.signal.aborted) {
          setPendingInvites(res.items);
        }
      } catch {
        if (!controller.signal.aborted) {
          setPendingInvites([]);
        }
      }
    }
    void loadPendingInvitations();

    return () => {
      controller.abort();
    };
  }, [session]);

  async function handleAcceptPendingInvite(invitationId: string): Promise<void> {
    setErrorMessage(null);
    setAcceptingInviteId(invitationId);
    try {
      const nextSession = await teamApi.acceptInvitationById(invitationId);
      haptic('success');
      applySession(nextSession);
      await navigate('/app');
    } catch (error: unknown) {
      haptic('error');
      if (error instanceof ApiClientError) {
        if (error.code === AuthErrorCode.InvitationEmailMismatch) {
          setErrorMessage(t('invitationEmailMismatchError'));
        } else if (error.code === AuthErrorCode.InvitationExpiredOrInactive) {
          setErrorMessage(t('invitationExpiredError'));
        } else {
          setErrorMessage(error.message);
        }
      } else {
        setErrorMessage(t('genericError'));
      }
    } finally {
      setAcceptingInviteId(null);
    }
  }

  async function submitWorkspace(): Promise<void> {
    setErrorMessage(null);
    if (!isNameValid) {
      haptic('error');
      setErrorMessage(t('requiredFieldsError'));
      return;
    }

    setSubmitting(true);
    try {
      await createWorkspace({
        name: name.trim(),
        defaultLanguage,
        timezone,
      });
      haptic('success');
      await navigate('/app');
    } catch (error: unknown) {
      haptic('error');
      if (error instanceof ApiClientError) {
        if (error.code === AuthErrorCode.RateLimited) {
          setErrorMessage(t('rateLimitedError'));
          return;
        }
        setErrorMessage(error.message);
        return;
      }
      setErrorMessage(t('genericError'));
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void submitWorkspace();
  }

  async function handleSignOut(): Promise<void> {
    setSigningOut(true);
    try {
      await logout();
      setSignOutDialogOpen(false);
      await navigate('/login');
    } finally {
      setSigningOut(false);
    }
  }

  const isBusy = submitting || acceptingInviteId !== null;

  return (
    <AuthCardLayout
      title={t('createWorkspaceTitle')}
      subtitle={t('createWorkspaceSubtitle')}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          {session ? (
            <span className="min-w-0 truncate text-xs text-muted-foreground">
              {t('signedInAsLabel')}{' '}
              <strong className="font-medium text-foreground" dir="ltr">
                {session.user.email}
              </strong>
            </span>
          ) : null}

          <div className="ms-auto flex items-center gap-3">
            {hasExistingWorkspace ? (
              <Link to="/app" className="text-xs font-semibold text-primary hover:underline">
                {t('backToWorkspace')}
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setSignOutDialogOpen(true);
              }}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <Logout2Icon aria-hidden="true" className="size-4 rtl:-scale-x-100" />
              <span>{t('signOutButton')}</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {errorMessage ? <Alert variant="error">{errorMessage}</Alert> : null}

        {pendingInvites.length > 0 ? (
          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                {t('pendingWorkspaceInvitesTitle')}
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t('pendingWorkspaceInvitesSubtitle')}
              </p>
            </div>

            <ul className="space-y-2">
              {pendingInvites.map((invite) => {
                const acceptingThis = acceptingInviteId === invite.id;
                return (
                  <li
                    key={invite.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/70 px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {invite.workspaceName}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {`${t(ROLE_LABEL_KEYS[invite.role])} · ${t('invitedByLabel')}: ${invite.invitedByName}`}
                      </p>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => {
                        void handleAcceptPendingInvite(invite.id);
                      }}
                    >
                      <span>{acceptingThis ? t('acceptingInvite') : t('acceptAndJoinButton')}</span>
                      {acceptingThis ? (
                        <Spinner />
                      ) : (
                        <ArrowRightIcon
                          aria-hidden="true"
                          className="repix-icon-nudge size-4 rtl:-scale-x-100"
                        />
                      )}
                    </Button>
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center gap-3 pt-2 text-xs font-medium text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              <span>{t('orCreateNewWorkspaceDivider')}</span>
              <span className="h-px flex-1 bg-border" />
            </div>
          </section>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="onboard-workspace-name">{t('workspaceNameLabel')}</Label>
            <div className="relative">
              <Input
                id="onboard-workspace-name"
                name="name"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t('workspaceNamePlaceholder')}
                disabled={isBusy}
                className="pe-10"
              />
              {isNameValid ? (
                <span className="pointer-events-none absolute inset-y-0 end-0 flex items-center pe-3.5 text-success">
                  <CheckCircleIcon aria-hidden="true" className="repix-icon-success size-4" />
                </span>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="onboard-workspace-language">{t('workspaceLanguageLabel')}</Label>
              <Listbox
                id="onboard-workspace-language"
                value={defaultLanguage}
                onChange={setDefaultLanguage}
                disabled={isBusy}
                options={[
                  { value: LanguageCode.Arabic, label: t('langArabic') },
                  { value: LanguageCode.English, label: t('langEnglish') },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onboard-workspace-timezone">{t('workspaceTimezoneLabel')}</Label>
              <Listbox
                id="onboard-workspace-timezone"
                value={timezone}
                onChange={setTimezone}
                disabled={isBusy}
                options={timezoneOptions.map((zone) => ({ value: zone, label: zone }))}
              />
            </div>
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={isBusy}>
            <span>{submitting ? t('createWorkspaceSubmitting') : t('createWorkspaceButton')}</span>
            {submitting ? (
              <Spinner />
            ) : (
              <ArrowRightIcon
                aria-hidden="true"
                className="repix-icon-nudge size-5 rtl:-scale-x-100"
              />
            )}
          </Button>
        </form>
      </div>

      <ConfirmDialog
        open={signOutDialogOpen}
        from="top"
        title={t('signOutConfirmTitle')}
        description={t('signOutConfirmDescription')}
        confirmLabel={signingOut ? t('signingOut') : t('signOutButton')}
        cancelLabel={t('signOutCancelButton')}
        closeLabel={t('dialogCloseLabel')}
        icon={<Logout2Icon aria-hidden="true" className="size-5 rtl:-scale-x-100" />}
        busy={signingOut}
        onCancel={() => setSignOutDialogOpen(false)}
        onConfirm={() => {
          void handleSignOut();
        }}
      />
    </AuthCardLayout>
  );
}
