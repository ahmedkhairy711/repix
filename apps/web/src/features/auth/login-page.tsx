import { OAuthLoginErrorCode } from '@repix/contracts';
import { ArrowRight, Building2, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/i18n/locale-provider';
import { AuthCardLayout } from './auth-card-layout';
import { useAuth } from './auth-provider';

export function GoogleMark(): ReactElement {
  return (
    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-xs bg-white p-1 shadow-2xs">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4">
        <path
          fill="var(--google-blue)"
          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
        />
        <path
          fill="var(--google-green)"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24Z"
        />
        <path
          fill="var(--google-yellow)"
          d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09Z"
        />
        <path
          fill="var(--google-red)"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
        />
      </svg>
    </span>
  );
}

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
    <AuthCardLayout
      title={t('loginTitle')}
      subtitle={t('loginSubtitle')}
      eyebrow={t('authEyebrowLogin')}
      step={1}
      footer={
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
          <span>{t('googleVerifiedBadge')}</span>
        </span>
      }
    >
      <div className="space-y-4">
        {oauthAlert ? <Alert variant={oauthAlert.variant}>{oauthAlert.message}</Alert> : null}

        <Button
          type="button"
          size="lg"
          className="h-12 w-full justify-between px-4 shadow-xs"
          disabled={redirecting}
          onClick={handleGoogleSignIn}
        >
          <span className="inline-flex items-center gap-3">
            <GoogleMark />
            <span>{redirecting ? t('redirectingToGoogle') : t('continueWithGoogle')}</span>
          </span>
          {redirecting ? (
            <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin" />
          ) : (
            <ArrowRight aria-hidden="true" className="size-4 shrink-0 rtl:-scale-x-100" />
          )}
        </Button>

        {/* Soft Bento Onboarding Preview Cards */}
        <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
          <div className="rounded-md border border-border/60 bg-secondary/55 p-3.5 text-start">
            <div className="flex items-center gap-2 text-xs font-semibold text-secondary-foreground">
              <Sparkles aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
              <span>{t('stepGoogleIdentity')}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {t('authCardBadge')}
            </p>
          </div>

          <div className="rounded-md border border-border/60 bg-background/80 p-3.5 text-start">
            <div className="flex items-center gap-2 text-xs font-semibold text-secondary-foreground">
              <Building2 aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
              <span>{t('stepBusinessWorkspace')}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {t('googleOnboardingHint')}
            </p>
          </div>
        </div>
      </div>
    </AuthCardLayout>
  );
}
