import { AuthErrorCode, LanguageCode } from '@repix/contracts';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import {
  DEFAULT_WORKSPACE_TIMEZONE,
  getTimezoneOptions,
} from '@/features/workspace/timezone-options';
import { ApiClientError } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import { AuthCardLayout } from './auth-card-layout';
import { useAuth } from './auth-provider';

function toLanguageCode(value: string): LanguageCode {
  return value === LanguageCode.Arabic ? LanguageCode.Arabic : LanguageCode.English;
}

export function RegisterPage() {
  const { register } = useAuth();
  const { locale, t } = useLocale();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [workspaceSlug, setWorkspaceSlug] = useState('');
  const [workspaceLanguage, setWorkspaceLanguage] = useState<LanguageCode>(locale);
  const [timezone, setTimezone] = useState<string>(DEFAULT_WORKSPACE_TIMEZONE);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const timezoneOptions = useMemo(() => getTimezoneOptions(), []);

  async function submitRegistration(): Promise<void> {
    setErrorMessage(null);
    setFieldErrors({});

    if (
      fullName.trim().length < 2 ||
      email.trim().length === 0 ||
      workspaceName.trim().length < 2
    ) {
      setErrorMessage(t('requiredFieldsError'));
      return;
    }

    if (password.length < 8) {
      setFieldErrors({ password: t('passwordTooShortError') });
      setErrorMessage(t('passwordTooShortError'));
      return;
    }

    setSubmitting(true);
    try {
      const normalizedSlug = workspaceSlug.trim().toLowerCase();
      await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        preferredLanguage: locale,
        workspace: {
          name: workspaceName.trim(),
          ...(normalizedSlug.length > 0 ? { slug: normalizedSlug } : {}),
          defaultLanguage: workspaceLanguage,
          timezone,
        },
      });
      await navigate('/app');
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.code === AuthErrorCode.RateLimited) {
          setErrorMessage(t('rateLimitedError'));
          return;
        }
        if (error.details) {
          const mapped: Record<string, string> = {};
          for (const [key, messagesList] of Object.entries(error.details)) {
            if (messagesList[0]) {
              mapped[key] = messagesList[0];
            }
          }
          setFieldErrors(mapped);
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
    void submitRegistration();
  }

  return (
    <AuthCardLayout
      title={t('registerTitle')}
      subtitle={t('registerSubtitle')}
      footer={
        <span>
          {t('alreadyHaveAccountPrompt')}{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            {t('signInLink')}
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errorMessage ? <Alert variant="error">{errorMessage}</Alert> : null}

        <div className="space-y-1.5">
          <Label htmlFor="register-full-name">{t('fullNameLabel')}</Label>
          <Input
            id="register-full-name"
            name="fullName"
            autoComplete="name"
            required
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            placeholder={t('fullNamePlaceholder')}
            aria-invalid={Boolean(fieldErrors.fullName)}
            disabled={submitting}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="register-email">{t('emailLabel')}</Label>
          <Input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={t('emailPlaceholder')}
            aria-invalid={Boolean(fieldErrors.email)}
            disabled={submitting}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="register-password">{t('passwordLabel')}</Label>
          <Input
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={t('passwordPlaceholder')}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? 'register-password-error' : undefined}
            disabled={submitting}
          />
          {fieldErrors.password ? (
            <p id="register-password-error" className="text-xs text-error">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        <div className="border-t border-border pt-4">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="register-workspace-name">{t('workspaceNameLabel')}</Label>
              <Input
                id="register-workspace-name"
                name="workspaceName"
                required
                value={workspaceName}
                onChange={(event) => setWorkspaceName(event.target.value)}
                placeholder={t('workspaceNamePlaceholder')}
                aria-invalid={Boolean(fieldErrors['workspace.name'])}
                disabled={submitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-workspace-slug">{t('workspaceSlugLabel')}</Label>
              <Input
                id="register-workspace-slug"
                name="workspaceSlug"
                dir="ltr"
                value={workspaceSlug}
                onChange={(event) => setWorkspaceSlug(event.target.value)}
                placeholder={t('workspaceSlugPlaceholder')}
                aria-invalid={Boolean(fieldErrors['workspace.slug'])}
                disabled={submitting}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="register-workspace-language">{t('workspaceLanguageLabel')}</Label>
                <Select
                  id="register-workspace-language"
                  value={workspaceLanguage}
                  onChange={(event) => setWorkspaceLanguage(toLanguageCode(event.target.value))}
                  disabled={submitting}
                >
                  <option value={LanguageCode.Arabic}>{t('langArabic')}</option>
                  <option value={LanguageCode.English}>{t('langEnglish')}</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="register-workspace-timezone">{t('workspaceTimezoneLabel')}</Label>
                <Select
                  id="register-workspace-timezone"
                  value={timezone}
                  onChange={(event) => setTimezone(event.target.value)}
                  disabled={submitting}
                >
                  {timezoneOptions.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>
        </div>

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? t('registerSubmitting') : t('registerButton')}
        </Button>
      </form>
    </AuthCardLayout>
  );
}
