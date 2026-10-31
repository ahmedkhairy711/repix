import { AuthErrorCode } from '@repix/contracts';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { SecretInput } from '@/components/ui/secret-input';
import { ApiClientError } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import { authApi } from './auth-api';
import { AuthCardLayout } from './auth-card-layout';

export function ResetPasswordPage() {
  const { t } = useLocale();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') ?? '').trim();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [tokenInvalid, setTokenInvalid] = useState(token.length === 0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function submitReset(): Promise<void> {
    setErrorMessage(null);

    if (newPassword.length < 8) {
      setErrorMessage(t('passwordTooShortError'));
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage(t('passwordMismatchError'));
      return;
    }

    setSubmitting(true);
    try {
      await authApi.resetPassword({
        token,
        newPassword,
      });
      await navigate('/login', { state: { passwordResetSuccess: true } });
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.code === AuthErrorCode.ResetTokenInvalid) {
          setTokenInvalid(true);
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
    void submitReset();
  }

  return (
    <AuthCardLayout
      title={t('resetTitle')}
      subtitle={t('resetSubtitle')}
      footer={
        <Link to="/login" className="font-medium text-primary hover:underline">
          {t('backToSignIn')}
        </Link>
      }
    >
      {tokenInvalid ? (
        <div className="space-y-4">
          <Alert variant="error">{t('resetMissingToken')}</Alert>
          <Link
            to="/forgot-password"
            className="inline-flex h-10 w-full items-center justify-center rounded-sm bg-secondary px-4 text-sm font-medium text-secondary-foreground hover:opacity-90"
          >
            {t('requestNewResetLink')}
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {errorMessage ? <Alert variant="error">{errorMessage}</Alert> : null}

          <div className="space-y-1.5">
            <Label htmlFor="reset-new-password">{t('newPasswordLabel')}</Label>
            <SecretInput
              id="reset-new-password"
              name="newPassword"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder={t('passwordPlaceholder')}
              disabled={submitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reset-confirm-password">{t('confirmPasswordLabel')}</Label>
            <SecretInput
              id="reset-confirm-password"
              name="confirmPassword"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder={t('passwordPlaceholder')}
              disabled={submitting}
            />
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            <span>{submitting ? t('resetSubmitting') : t('resetButton')}</span>
            {submitting ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <ArrowRight aria-hidden="true" className="size-4 rtl:-scale-x-100" />
            )}
          </Button>
        </form>
      )}
    </AuthCardLayout>
  );
}
