import { AuthErrorCode } from '@repix/contracts';
import { ArrowRight, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AuthCardLayout } from '@/features/auth/auth-card-layout';
import { useAuth } from '@/features/auth/auth-provider';
import { GoogleMark } from '@/features/auth/login-page';
import { ApiClientError } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import { teamApi } from './team-api';

export function AcceptInvitationPage(): ReactElement {
  const { status, session, startGoogleSignIn, applySession, logout } = useAuth();
  const { locale, t } = useLocale();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [accepting, setAccepting] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const rawToken = searchParams.get('token')?.trim() ?? '';
  const hasValidToken = rawToken.length >= 16;

  function handleGoogleRedirect(): void {
    setRedirecting(true);
    const returnTo = `/invitations/accept?token=${encodeURIComponent(rawToken)}`;
    startGoogleSignIn(locale, returnTo);
  }

  async function handleAcceptInvitation(): Promise<void> {
    if (!hasValidToken) {
      return;
    }

    setErrorMessage(null);
    setAccepting(true);
    try {
      const updatedSession = await teamApi.acceptInvitationByToken({ token: rawToken });
      applySession(updatedSession);
      await navigate('/app');
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.code === AuthErrorCode.InvitationEmailMismatch) {
          setErrorMessage(t('invitationEmailMismatchError'));
        } else if (error.code === AuthErrorCode.InvitationExpiredOrInactive) {
          setErrorMessage(t('invitationExpiredError'));
        } else if (error.code === AuthErrorCode.InvitationNotFound) {
          setErrorMessage(t('invitationNotFoundError'));
        } else {
          setErrorMessage(error.message);
        }
      } else {
        setErrorMessage(t('genericError'));
      }
    } finally {
      setAccepting(false);
    }
  }

  async function handleSwitchGoogleAccount(): Promise<void> {
    await logout();
    setErrorMessage(null);
  }

  return (
    <AuthCardLayout
      title={t('acceptInviteTitle')}
      subtitle={t('acceptInviteSubtitle')}
      eyebrow={t('authEyebrowInvitation')}
      step={status === 'authenticated' ? 2 : 1}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
            <span>{t('googleVerifiedBadge')}</span>
          </span>
          <Link to="/login" className="text-xs font-semibold text-primary hover:underline">
            {t('backToLoginLink')}
          </Link>
        </div>
      }
    >
      <div className="space-y-4">
        {!hasValidToken ? (
          <Alert variant="error">{t('missingInviteTokenAlert')}</Alert>
        ) : status === 'loading' ? (
          <output
            aria-live="polite"
            className="flex items-center gap-2.5 rounded-md border border-border/60 bg-background/80 p-4 text-sm text-muted-foreground"
          >
            <Loader2 aria-hidden="true" className="size-4 animate-spin text-primary" />
            <span>{t('loadingSession')}</span>
          </output>
        ) : status === 'unauthenticated' ? (
          <Button
            type="button"
            size="lg"
            className="h-12 w-full justify-between px-4 shadow-xs"
            disabled={redirecting}
            onClick={handleGoogleRedirect}
          >
            <span className="inline-flex items-center gap-3">
              <GoogleMark />
              <span>{redirecting ? t('redirectingToGoogle') : t('signInToAcceptButton')}</span>
            </span>
            {redirecting ? (
              <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin" />
            ) : (
              <ArrowRight aria-hidden="true" className="size-4 shrink-0 rtl:-scale-x-100" />
            )}
          </Button>
        ) : (
          <>
            {errorMessage ? <Alert variant="error">{errorMessage}</Alert> : null}

            {session ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/70 bg-background/80 p-4">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">{t('signedInAsLabel')}</p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-foreground" dir="ltr">
                    {session.user.email}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={accepting}
                  onClick={() => {
                    void handleSwitchGoogleAccount();
                  }}
                >
                  <LogOut aria-hidden="true" className="size-3.5" />
                  <span>{t('signOutButton')}</span>
                </Button>
              </div>
            ) : null}

            <Button
              type="button"
              size="lg"
              className="h-12 w-full shadow-xs"
              disabled={accepting}
              onClick={() => {
                void handleAcceptInvitation();
              }}
            >
              <span>{accepting ? t('acceptingInvite') : t('acceptAndJoinButton')}</span>
              {accepting ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <ArrowRight aria-hidden="true" className="size-4 rtl:-scale-x-100" />
              )}
            </Button>
          </>
        )}
      </div>
    </AuthCardLayout>
  );
}
