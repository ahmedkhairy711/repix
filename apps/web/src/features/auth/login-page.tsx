import { OAuthLoginErrorCode } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { useLocale } from '@/lib/i18n/locale-provider';
import { AuthCardLayout } from './auth-card-layout';
import { useAuth } from './auth-provider';
import { GoogleSignInButton } from './google-sign-in-button';

export function LoginPage(): ReactElement {
  const { startGoogleSignIn } = useAuth();
  const { locale, t } = useLocale();
  const [searchParams] = useSearchParams();
  const [redirecting, setRedirecting] = useState(false);

  const errorCode = searchParams.get('error');

  function resolveOAuthAlert(): { variant: 'info' | 'error'; message: string } | null {
    if (!errorCode) {
      return null;
    }
    switch (errorCode) {
      case OAuthLoginErrorCode.Cancelled:
        return { variant: 'info', message: t('oauthCancelledAlert') };
      case OAuthLoginErrorCode.UnverifiedEmail:
        return { variant: 'error', message: t('oauthUnverifiedAlert') };
      case OAuthLoginErrorCode.AccountDisabled:
        return { variant: 'error', message: t('oauthDisabledAlert') };
      case OAuthLoginErrorCode.NotConfigured:
        return { variant: 'error', message: t('oauthNotConfiguredAlert') };
      default:
        return { variant: 'error', message: t('oauthFailedAlert') };
    }
  }

  const oauthAlert = resolveOAuthAlert();

  function handleGoogleSignIn(): void {
    setRedirecting(true);
    startGoogleSignIn(locale);
  }

  return (
    <AuthCardLayout title={t('loginTitle')} subtitle={t('loginSubtitle')}>
      <div className="space-y-5">
        {oauthAlert ? <Alert variant={oauthAlert.variant}>{oauthAlert.message}</Alert> : null}

        <GoogleSignInButton
          label={redirecting ? t('redirectingToGoogle') : t('continueWithGoogle')}
          busy={redirecting}
          onClick={handleGoogleSignIn}
        />

        <p className="text-sm text-muted-foreground">{t('googleOnboardingHint')}</p>

        <nav
          aria-label="Legal"
          className="flex flex-wrap items-center gap-4 border-t border-border pt-4 text-xs text-muted-foreground"
        >
          <Link to="/privacy" className="hover:text-foreground hover:underline">
            {t('privacyPolicyLink')}
          </Link>
          <Link to="/terms" className="hover:text-foreground hover:underline">
            {t('termsOfServiceLink')}
          </Link>
        </nav>
      </div>
    </AuthCardLayout>
  );
}
