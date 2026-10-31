import {
  AuthErrorCode,
  LanguageCode,
  type PendingUserInvitationDto,
  type TenantRole,
} from '@repix/contracts';
import { ArrowRight, Building2, CheckCircle2, Link2, Loader2, LogOut, Users } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { AuthCardLayout } from '@/features/auth/auth-card-layout';
import { useAuth } from '@/features/auth/auth-provider';
import { teamApi } from '@/features/team/team-api';
import { ApiClientError } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { DEFAULT_WORKSPACE_TIMEZONE, getTimezoneOptions } from './timezone-options';

function toLanguageCode(value: string): LanguageCode {
  return value === LanguageCode.Arabic ? LanguageCode.Arabic : LanguageCode.English;
}

const ROLE_LABEL_KEYS: Record<TenantRole, MessageKey> = {
  owner: 'roleOwner',
  admin: 'roleAdmin',
  agent: 'roleAgent',
};

function deriveSlugPreview(name: string, slug: string): string {
  const raw = slug.trim().length > 0 ? slug : name;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'noor-clinic';
}

export function CreateWorkspacePage() {
  const { session, createWorkspace, applySession, logout } = useAuth();
  const { locale, t } = useLocale();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [defaultLanguage, setDefaultLanguage] = useState<LanguageCode>(locale);
  const [timezone, setTimezone] = useState<string>(DEFAULT_WORKSPACE_TIMEZONE);
  const [submitting, setSubmitting] = useState(false);
  const [acceptingInviteId, setAcceptingInviteId] = useState<string | null>(null);
  const [pendingInvites, setPendingInvites] = useState<PendingUserInvitationDto[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const timezoneOptions = useMemo(() => getTimezoneOptions(), []);
  const hasExistingWorkspace = Boolean(session?.activeWorkspace);
  const isNameValid = name.trim().length >= 2;
  const slugPreview = useMemo(() => deriveSlugPreview(name, slug), [name, slug]);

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
      applySession(nextSession);
      await navigate('/app');
    } catch (error: unknown) {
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
      setErrorMessage(t('requiredFieldsError'));
      return;
    }

    setSubmitting(true);
    try {
      const normalizedSlug = slug.trim().toLowerCase();
      await createWorkspace({
        name: name.trim(),
        ...(normalizedSlug.length > 0 ? { slug: normalizedSlug } : {}),
        defaultLanguage,
        timezone,
      });
      await navigate('/app');
    } catch (error: unknown) {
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
    await logout();
    await navigate('/login');
  }

  const isBusy = submitting || acceptingInviteId !== null;

  return (
    <AuthCardLayout
      title={t('createWorkspaceTitle')}
      subtitle={t('createWorkspaceSubtitle')}
      eyebrow={t('authEyebrowOnboarding')}
      step={2}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          {session ? (
            <span className="truncate text-xs text-muted-foreground">
              {t('signedInAsLabel')}{' '}
              <strong className="font-medium text-foreground" dir="ltr">
                {session.user.email}
              </strong>
            </span>
          ) : null}

          <div className="ms-auto flex items-center gap-3">
            {hasExistingWorkspace ? (
              <Link to="/app" className="text-xs font-semibold text-primary hover:underline">
                {t('activeWorkspaceLabel')}
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => {
                void handleSignOut();
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <LogOut aria-hidden="true" className="size-3.5" />
              <span>{t('signOutButton')}</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {errorMessage ? <Alert variant="error">{errorMessage}</Alert> : null}

        {/* 1-Click Pending Team Invitations Bento Card */}
        {pendingInvites.length > 0 ? (
          <div className="space-y-3 rounded-xl border border-primary/25 bg-secondary/50 p-4">
            <div className="flex items-start gap-2.5">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-sm bg-card text-primary shadow-2xs">
                <Users aria-hidden="true" className="size-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-secondary-foreground">
                  {t('pendingWorkspaceInvitesTitle')}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t('pendingWorkspaceInvitesSubtitle')}
                </p>
              </div>
            </div>

            <ul className="space-y-2.5">
              {pendingInvites.map((invite) => {
                const acceptingThis = acceptingInviteId === invite.id;
                return (
                  <li
                    key={invite.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/70 bg-card px-3.5 py-3 shadow-2xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-secondary-foreground">
                          {invite.workspaceName}
                        </span>
                        <span className="rounded-pill bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                          {t(ROLE_LABEL_KEYS[invite.role])}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {`${t('invitedByLabel')}: ${invite.invitedByName}`}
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
                        <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
                      ) : (
                        <ArrowRight aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
                      )}
                    </Button>
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center gap-3 pt-1 text-xs font-medium text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              <span>{t('orCreateNewWorkspaceDivider')}</span>
              <span className="h-px flex-1 bg-border" />
            </div>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="onboard-workspace-name">{t('workspaceNameLabel')}</Label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3.5 text-muted-foreground">
                <Building2 aria-hidden="true" className="size-4" />
              </span>
              <Input
                id="onboard-workspace-name"
                name="name"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t('workspaceNamePlaceholder')}
                disabled={isBusy}
                className="ps-10 pe-10"
              />
              {isNameValid ? (
                <span className="pointer-events-none absolute inset-y-0 end-0 flex items-center pe-3.5 text-success">
                  <CheckCircle2 aria-hidden="true" className="size-4" />
                </span>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="onboard-workspace-slug">{t('workspaceSlugLabel')}</Label>
              <span
                dir="ltr"
                className="rounded-pill bg-background px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
              >
                {`${t('workspaceSlugPreviewPrefix')}${slugPreview}`}
              </span>
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3.5 text-muted-foreground">
                <Link2 aria-hidden="true" className="size-4" />
              </span>
              <Input
                id="onboard-workspace-slug"
                name="slug"
                dir="ltr"
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                placeholder={t('workspaceSlugPlaceholder')}
                disabled={isBusy}
                className="ps-10"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="onboard-workspace-language">{t('workspaceLanguageLabel')}</Label>
              <Select
                id="onboard-workspace-language"
                value={defaultLanguage}
                onChange={(event) => setDefaultLanguage(toLanguageCode(event.target.value))}
                disabled={isBusy}
              >
                <option value={LanguageCode.Arabic}>{t('langArabic')}</option>
                <option value={LanguageCode.English}>{t('langEnglish')}</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onboard-workspace-timezone">{t('workspaceTimezoneLabel')}</Label>
              <Select
                id="onboard-workspace-timezone"
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
                disabled={isBusy}
              >
                {timezoneOptions.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <Button type="submit" size="lg" className="h-12 w-full shadow-xs" disabled={isBusy}>
            <span>{submitting ? t('createWorkspaceSubmitting') : t('createWorkspaceButton')}</span>
            {submitting ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <ArrowRight aria-hidden="true" className="size-4 rtl:-scale-x-100" />
            )}
          </Button>
        </form>
      </div>
    </AuthCardLayout>
  );
}
