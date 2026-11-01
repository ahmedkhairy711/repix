import { AuthErrorCode } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { LtrLine } from '@/components/ui/ltr-line';
import { ArrowRightIcon, Logout2Icon } from '@/components/ui/icons';
import { Spinner } from '@/components/ui/spinner';
import { AuthCardLayout } from '@/features/auth/auth-card-layout';
import { useAuth } from '@/features/auth/auth-provider';
import { GoogleSignInButton } from '@/features/auth/google-sign-in-button';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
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
      haptic('success');
      applySession(updatedSession);
      await navigate('/app');
    } catch (error: unknown) {
      haptic('error');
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
      footer={
        <Link to="/login" className="text-sm font-medium text-primary hover:underline">
          {t('backToLoginLink')}
        </Link>
      }
    >
      <div className="space-y-4">
        {!hasValidToken ? (
          <Alert variant="error">{t('missingInviteTokenAlert')}</Alert>
        ) : status === 'loading' ? (
          <output
            aria-live="polite"
            className="flex items-center gap-2.5 rounded-md border border-border/70 p-4 text-sm text-muted-foreground"
          >
            <Spinner className="text-primary" />
            <span>{t('loadingSession')}</span>
          </output>
        ) : status === 'unauthenticated' ? (
          <GoogleSignInButton
            label={redirecting ? t('redirectingToGoogle') : t('signInToAcceptButton')}
            busy={redirecting}
            onClick={handleGoogleRedirect}
          />
        ) : (
          <>
            {errorMessage ? <Alert variant="error">{errorMessage}</Alert> : null}

            {session ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/70 p-4">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">{t('signedInAsLabel')}</p>
                  <LtrLine className="mt-0.5 text-sm font-semibold text-foreground">
                    {session.user.email}
                  </LtrLine>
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
                  <Logout2Icon aria-hidden="true" className="size-4 rtl:-scale-x-100" />
                  <span>{t('signOutButton')}</span>
                </Button>
              </div>
            ) : null}

            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={accepting}
              onClick={() => {
                void handleAcceptInvitation();
              }}
            >
              <span>{accepting ? t('acceptingInvite') : t('acceptAndJoinButton')}</span>
              {accepting ? (
                <Spinner />
              ) : (
                <ArrowRightIcon
                  aria-hidden="true"
                  className="repix-icon-nudge size-4 rtl:-scale-x-100"
                />
              )}
            </Button>
          </>
        )}
      </div>
    </AuthCardLayout>
  );
}
