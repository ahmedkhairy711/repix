import { AuthErrorCode, LanguageCode } from '@repix/contracts';
import { ArrowRight, Building2, Link2, Loader2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { AuthCardLayout } from '@/features/auth/auth-card-layout';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiClientError } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import { DEFAULT_WORKSPACE_TIMEZONE, getTimezoneOptions } from './timezone-options';

function toLanguageCode(value: string): LanguageCode {
  return value === LanguageCode.Arabic ? LanguageCode.Arabic : LanguageCode.English;
}

export function CreateWorkspacePage() {
  const { session, createWorkspace } = useAuth();
  const { locale, t } = useLocale();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [defaultLanguage, setDefaultLanguage] = useState<LanguageCode>(locale);
  const [timezone, setTimezone] = useState<string>(DEFAULT_WORKSPACE_TIMEZONE);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const timezoneOptions = useMemo(() => getTimezoneOptions(), []);
  const hasExistingWorkspace = Boolean(session?.activeWorkspace);

  async function submitWorkspace(): Promise<void> {
    setErrorMessage(null);
    if (name.trim().length < 2) {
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

  return (
    <AuthCardLayout
      title={t('createWorkspaceTitle')}
      subtitle={t('createWorkspaceSubtitle')}
      footer={
        hasExistingWorkspace ? (
          <Link to="/app" className="font-medium text-primary hover:underline">
            {t('activeWorkspaceLabel')}
          </Link>
        ) : undefined
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errorMessage ? <Alert variant="error">{errorMessage}</Alert> : null}

        <div className="space-y-1.5">
          <Label htmlFor="onboard-workspace-name">{t('workspaceNameLabel')}</Label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
              <Building2 aria-hidden="true" className="size-4" />
            </span>
            <Input
              id="onboard-workspace-name"
              name="name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('workspaceNamePlaceholder')}
              disabled={submitting}
              className="ps-9"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="onboard-workspace-slug">{t('workspaceSlugLabel')}</Label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
              <Link2 aria-hidden="true" className="size-4" />
            </span>
            <Input
              id="onboard-workspace-slug"
              name="slug"
              dir="ltr"
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              placeholder={t('workspaceSlugPlaceholder')}
              disabled={submitting}
              className="ps-9"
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
              disabled={submitting}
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

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          <span>{submitting ? t('createWorkspaceSubmitting') : t('createWorkspaceButton')}</span>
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
