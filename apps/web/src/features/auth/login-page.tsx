import { AuthErrorCode } from '@repix/contracts';
import { ArrowRight, Loader2, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SecretInput } from '@/components/ui/secret-input';
import { ApiClientError } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import { AuthCardLayout } from './auth-card-layout';
import { useAuth } from './auth-provider';

function hasPasswordResetSuccess(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    'passwordResetSuccess' in state &&
    state.passwordResetSuccess === true
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const { t } = useLocale();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const showResetBanner = hasPasswordResetSuccess(location.state);

  async function submitLogin(): Promise<void> {
    setErrorMessage(null);

    if (email.trim().length === 0 || password.length === 0) {
      setErrorMessage(t('requiredFieldsError'));
      return;
    }

    setSubmitting(true);
    try {
      const signedIn = await login({
        email: email.trim(),
        password,
      });
      await navigate(signedIn.activeWorkspace ? '/app' : '/onboarding/workspace');
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.code === AuthErrorCode.InvalidCredentials) {
          setErrorMessage(t('invalidCredentialsError'));
          return;
        }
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
    void submitLogin();
  }

  return (
    <AuthCardLayout
      title={t('loginTitle')}
      subtitle={t('loginSubtitle')}
      footer={
        <span>
          {t('noAccountPrompt')}{' '}
          <Link to="/register" className="font-medium text-primary hover:underline">
            {t('createAccountLink')}
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {showResetBanner && !errorMessage ? (
          <Alert variant="success">{t('resetSuccess')}</Alert>
        ) : null}

        {errorMessage ? <Alert variant="error">{errorMessage}</Alert> : null}

        <div className="space-y-1.5">
          <Label htmlFor="login-email">{t('emailLabel')}</Label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
              <Mail aria-hidden="true" className="size-4" />
            </span>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={t('emailPlaceholder')}
              disabled={submitting}
              className="ps-9"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="login-password">{t('passwordLabel')}</Label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              {t('forgotPasswordLink')}
            </Link>
          </div>
          <SecretInput
            id="login-password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={t('passwordPlaceholder')}
            disabled={submitting}
          />
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          <span>{submitting ? t('loginSubmitting') : t('loginButton')}</span>
          {submitting ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <ArrowRight aria-hidden="true" className="size-4 rtl:-scale-x-100" />
          )}
        </Button>
      </form>
    </AuthCardLayout>
  );
}
