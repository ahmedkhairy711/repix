import { AuthErrorCode } from '@repix/contracts';
import { ArrowRight, Loader2, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import { authApi } from './auth-api';
import { AuthCardLayout } from './auth-card-layout';

export function ForgotPasswordPage() {
  const { t } = useLocale();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function submitForgot(): Promise<void> {
    setErrorMessage(null);
    if (email.trim().length === 0) {
      setErrorMessage(t('requiredFieldsError'));
      return;
    }

    setSubmitting(true);
    try {
      await authApi.forgotPassword({ email: email.trim() });
      setSubmitted(true);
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
    void submitForgot();
  }

  return (
    <AuthCardLayout
      title={t('forgotTitle')}
      subtitle={t('forgotSubtitle')}
      footer={
        <Link to="/login" className="font-medium text-primary hover:underline">
          {t('backToSignIn')}
        </Link>
      }
    >
      {submitted ? (
        <Alert variant="success">{t('forgotSuccess')}</Alert>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {errorMessage ? <Alert variant="error">{errorMessage}</Alert> : null}

          <div className="space-y-1.5">
            <Label htmlFor="forgot-email">{t('emailLabel')}</Label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
                <Mail aria-hidden="true" className="size-4" />
              </span>
              <Input
                id="forgot-email"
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

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            <span>{submitting ? t('forgotSubmitting') : t('forgotButton')}</span>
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
