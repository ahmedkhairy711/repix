import { AuthErrorCode, BusinessCategory, LanguageCode, TenantRole } from '@repix/contracts';
import type { BusinessProfileDto } from '@repix/contracts';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { RestartIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/features/auth/auth-provider';
import { getTimezoneOptions } from '@/features/workspace/timezone-options';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { businessApi } from './business-api';
import { fieldErrorKey } from './field-errors';
import { OpenStatusLabel } from './open-status-label';
import { WorkingHoursCard } from './working-hours-card';

const DESCRIPTION_LIMIT = 500;

const CATEGORY_LABEL_KEYS: Record<BusinessCategory, MessageKey> = {
  [BusinessCategory.ClinicMedical]: 'categoryClinic',
  [BusinessCategory.BeautySalon]: 'categoryBeauty',
  [BusinessCategory.ApparelRetail]: 'categoryApparel',
  [BusinessCategory.RestaurantCafe]: 'categoryRestaurant',
  [BusinessCategory.EducationTraining]: 'categoryEducation',
  [BusinessCategory.RealEstate]: 'categoryRealEstate',
  [BusinessCategory.Services]: 'categoryServices',
  [BusinessCategory.Other]: 'categoryOther',
};

interface FormState {
  displayName: string;
  category: BusinessCategory | '';
  categoryCustomLabel: string;
  description: string;
  defaultLanguage: LanguageCode;
  timezone: string;
  publicPhone: string;
  publicWhatsapp: string;
  businessEmail: string;
  website: string;
  governorateCity: string;
  streetAddress: string;
  mapLink: string;
}

type TextField = Exclude<keyof FormState, 'category' | 'defaultLanguage'>;

function toFormState(profile: BusinessProfileDto): FormState {
  return {
    displayName: profile.displayName,
    category: profile.category ?? '',
    categoryCustomLabel: profile.categoryCustomLabel ?? '',
    description: profile.description ?? '',
    defaultLanguage: profile.defaultLanguage,
    timezone: profile.timezone,
    publicPhone: profile.publicPhone ?? '',
    publicWhatsapp: profile.publicWhatsapp ?? '',
    businessEmail: profile.businessEmail ?? '',
    website: profile.website ?? '',
    governorateCity: profile.governorateCity ?? '',
    streetAddress: profile.streetAddress ?? '',
    mapLink: profile.mapLink ?? '',
  };
}

function Field({
  id,
  label,
  errorKey,
  children,
}: {
  id: string;
  label: string;
  errorKey: MessageKey | null;
  children: ReactNode;
}): ReactElement {
  const { t } = useLocale();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {errorKey ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-foreground">
          {t(errorKey)}
        </p>
      ) : null}
    </div>
  );
}

function ReadOnlyRow({ label, value }: { label: string; value: string | null }): ReactElement {
  return (
    <div className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:justify-between sm:gap-6">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm font-medium break-words text-foreground sm:text-end">
        {value ?? '-'}
      </dd>
    </div>
  );
}

export function BusinessProfilePage(): ReactElement | null {
  const { session } = useAuth();
  const [reloadSeed, setReloadSeed] = useState(0);
  const workspace = session?.activeWorkspace;
  if (!workspace) {
    return null;
  }

  return (
    <BusinessProfileContent
      key={`${workspace.id}:${String(reloadSeed)}`}
      workspaceId={workspace.id}
      canEdit={workspace.role === TenantRole.Owner || workspace.role === TenantRole.Admin}
      onReload={() => setReloadSeed((seed) => seed + 1)}
    />
  );
}

function BusinessProfileContent({
  workspaceId,
  canEdit,
  onReload,
}: {
  workspaceId: string;
  canEdit: boolean;
  onReload: () => void;
}): ReactElement {
  const { refreshSession } = useAuth();
  const { locale, t } = useLocale();
  const formId = useId();

  const [profile, setProfile] = useState<BusinessProfileDto | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const timezoneOptions = useMemo(() => getTimezoneOptions(), []);

  useEffect(() => {
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const loaded = await businessApi.getProfile(workspaceId, controller.signal);
        if (!controller.signal.aborted) {
          setProfile(loaded);
          setForm(toFormState(loaded));
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoadError(true);
        }
      }
    }
    void load();
    return () => {
      controller.abort();
    };
  }, [workspaceId]);

  const handleInsufficientRole = useCallback(() => {
    setErrorMessage(t('insufficientRoleError'));
    void refreshSession();
  }, [refreshSession, t]);

  if (loadError) {
    return (
      <Card className="space-y-4">
        <Alert variant="error">{t('businessLoadError')}</Alert>
        <Button type="button" variant="outline" size="sm" onClick={onReload}>
          <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
          <span>{t('retryAction')}</span>
        </Button>
      </Card>
    );
  }

  if (!profile || !form) {
    return (
      <Card>
        <output aria-live="polite" className="sr-only">
          {t('businessLoading')}
        </output>
        <div aria-hidden="true" className="space-y-4">
          <div className="repix-skeleton h-5 w-40" />
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="space-y-2">
              <div className="repix-skeleton h-3.5 w-28" />
              <div className="repix-skeleton h-11 w-full" />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  const currentForm = form;
  const currentProfile = profile;
  const errorKeyFor = (field: string): MessageKey | null => fieldErrorKey(fieldErrors[field]?.[0]);

  function setField<TKey extends keyof FormState>(key: TKey, value: FormState[TKey]): void {
    setSaved(false);
    setForm((current) => (current ? { ...current, [key]: value } : current));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!currentForm.category) {
      haptic('error');
      setFieldErrors({ category: ['CATEGORY_REQUIRED'] });
      setErrorMessage(t('errorFixFields'));
      return;
    }

    setSaving(true);
    setSaved(false);
    setErrorMessage(null);
    setFieldErrors({});
    try {
      const updated = await businessApi.updateProfile(currentProfile.workspaceId, {
        ...currentForm,
        category: currentForm.category,
        expectedVersion: currentProfile.version,
      });
      haptic('success');
      setProfile(updated);
      setForm(toFormState(updated));
      setSaved(true);
      await refreshSession();
    } catch (error: unknown) {
      haptic('error');
      if (error instanceof ApiClientError) {
        if (error.code === AuthErrorCode.BusinessProfileVersionConflict) {
          setConflict(true);
          return;
        }
        if (error.code === AuthErrorCode.InsufficientRole) {
          handleInsufficientRole();
          return;
        }
        if (error.code === AuthErrorCode.ValidationError && error.details) {
          setFieldErrors(error.details);
          setErrorMessage(t('errorFixFields'));
          return;
        }
      }
      setErrorMessage(t('genericError'));
    } finally {
      setSaving(false);
    }
  }

  const lastUpdated = profile.lastUpdatedByName
    ? t('businessLastUpdated')
        .replace('{name}', profile.lastUpdatedByName)
        .replace(
          '{date}',
          new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
            dateStyle: 'medium',
            timeStyle: 'short',
          }).format(new Date(profile.lastUpdatedAt)),
        )
    : null;

  const inputId = (name: string): string => `${formId}-${name}`;
  const fieldProps = (name: TextField) => ({
    id: inputId(name),
    value: currentForm[name],
    disabled: saving,
    'aria-invalid': errorKeyFor(name) ? true : undefined,
    'aria-describedby': errorKeyFor(name) ? `${inputId(name)}-error` : undefined,
    onChange: (event: { target: { value: string } }) => setField(name, event.target.value),
  });

  const categoryOptions = Object.values(BusinessCategory).map((value) => ({
    value,
    label: t(CATEGORY_LABEL_KEYS[value]),
  }));

  return (
    <div className="space-y-4">
      <header className="px-1 pt-2 pb-2 text-start">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          {t('businessPageTitle')}
        </h1>
        <p className="mt-2 text-base text-muted-foreground">{t('businessPageSubtitle')}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
          {profile.workingHours ? (
            <OpenStatusLabel
              hours={profile.workingHours}
              timezone={profile.timezone}
              className="text-foreground"
            />
          ) : null}
          {lastUpdated ? <p className="text-sm text-muted-foreground">{lastUpdated}</p> : null}
        </div>
      </header>

      {!canEdit ? <Alert variant="info">{t('businessReadOnlyNotice')}</Alert> : null}

      {conflict ? (
        <Alert variant="error">
          <p>{t('businessConflict')}</p>
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={onReload}>
            <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
            <span>{t('businessLoadLatest')}</span>
          </Button>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-3 lg:gap-4 xl:grid-cols-2">
        {canEdit ? (
          <Card>
            <CardTitle>{t('businessDetailsHeading')}</CardTitle>
            <form
              onSubmit={(event) => {
                void handleSubmit(event);
              }}
              noValidate
              className="mt-4 space-y-4"
            >
              <Field
                id={inputId('displayName')}
                label={t('businessDisplayName')}
                errorKey={errorKeyFor('displayName')}
              >
                <Input {...fieldProps('displayName')} required />
              </Field>

              <Field
                id={inputId('category')}
                label={t('businessCategory')}
                errorKey={errorKeyFor('category')}
              >
                <Listbox
                  id={inputId('category')}
                  value={currentForm.category}
                  placeholder={t('businessCategoryPlaceholder')}
                  options={categoryOptions}
                  disabled={saving}
                  onChange={(value) => setField('category', value)}
                />
              </Field>

              {currentForm.category === BusinessCategory.Other ? (
                <Field
                  id={inputId('categoryCustomLabel')}
                  label={t('businessCategoryCustom')}
                  errorKey={errorKeyFor('categoryCustomLabel')}
                >
                  <Input {...fieldProps('categoryCustomLabel')} maxLength={60} />
                </Field>
              ) : null}

              <Field
                id={inputId('description')}
                label={t('businessDescription')}
                errorKey={errorKeyFor('description')}
              >
                <textarea
                  id={inputId('description')}
                  value={currentForm.description}
                  disabled={saving}
                  rows={3}
                  maxLength={DESCRIPTION_LIMIT}
                  onChange={(event) => setField('description', event.target.value)}
                  className="flex w-full rounded-sm border border-input bg-card px-3.5 py-2.5 text-start text-sm text-foreground transition-[border-color] duration-(--duration-base) hover:border-muted-foreground/50 focus:border-primary disabled:cursor-not-allowed disabled:opacity-50"
                />
                <p className="text-end text-xs text-muted-foreground tabular-nums" dir="ltr">
                  {`${String(currentForm.description.length)} / ${String(DESCRIPTION_LIMIT)}`}
                </p>
              </Field>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  id={inputId('publicPhone')}
                  label={t('businessPhone')}
                  errorKey={errorKeyFor('publicPhone')}
                >
                  <Input
                    {...fieldProps('publicPhone')}
                    type="tel"
                    dir="ltr"
                    placeholder="010 1234 5678"
                  />
                </Field>
                <Field
                  id={inputId('publicWhatsapp')}
                  label={t('businessWhatsapp')}
                  errorKey={errorKeyFor('publicWhatsapp')}
                >
                  <Input
                    {...fieldProps('publicWhatsapp')}
                    type="tel"
                    dir="ltr"
                    placeholder="010 1234 5678"
                  />
                </Field>
                <Field
                  id={inputId('businessEmail')}
                  label={t('businessEmail')}
                  errorKey={errorKeyFor('businessEmail')}
                >
                  <Input {...fieldProps('businessEmail')} type="email" dir="ltr" />
                </Field>
                <Field
                  id={inputId('website')}
                  label={t('businessWebsite')}
                  errorKey={errorKeyFor('website')}
                >
                  <Input {...fieldProps('website')} dir="ltr" placeholder="https://" />
                </Field>
              </div>

              <Field
                id={inputId('governorateCity')}
                label={t('businessCity')}
                errorKey={errorKeyFor('governorateCity')}
              >
                <Input {...fieldProps('governorateCity')} maxLength={120} />
              </Field>
              <Field
                id={inputId('streetAddress')}
                label={t('businessAddress')}
                errorKey={errorKeyFor('streetAddress')}
              >
                <Input {...fieldProps('streetAddress')} maxLength={250} />
              </Field>
              <Field
                id={inputId('mapLink')}
                label={t('businessMapLink')}
                errorKey={errorKeyFor('mapLink')}
              >
                <Input {...fieldProps('mapLink')} dir="ltr" placeholder="https://" />
              </Field>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  id={inputId('defaultLanguage')}
                  label={t('workspaceLanguageLabel')}
                  errorKey={errorKeyFor('defaultLanguage')}
                >
                  <Listbox
                    id={inputId('defaultLanguage')}
                    value={currentForm.defaultLanguage}
                    disabled={saving}
                    options={[
                      { value: LanguageCode.Arabic, label: t('langArabic') },
                      { value: LanguageCode.English, label: t('langEnglish') },
                    ]}
                    onChange={(value) => setField('defaultLanguage', value)}
                  />
                </Field>
                <Field
                  id={inputId('timezone')}
                  label={t('workspaceTimezoneLabel')}
                  errorKey={errorKeyFor('timezone')}
                >
                  <Listbox
                    id={inputId('timezone')}
                    value={currentForm.timezone}
                    disabled={saving}
                    options={[...new Set([currentProfile.timezone, ...timezoneOptions])].map(
                      (zone) => ({ value: zone, label: zone }),
                    )}
                    onChange={(value) => setField('timezone', value)}
                  />
                </Field>
              </div>

              {currentForm.timezone !== currentProfile.timezone && currentProfile.workingHours ? (
                <Alert variant="info">{t('businessTimezoneNotice')}</Alert>
              ) : null}
              {errorMessage ? <Alert variant="error">{errorMessage}</Alert> : null}
              {saved ? <Alert variant="success">{t('businessSaved')}</Alert> : null}

              <Button type="submit" disabled={saving || conflict}>
                {saving ? <Spinner /> : null}
                <span>{saving ? t('savingAction') : t('businessSaveButton')}</span>
              </Button>
            </form>
          </Card>
        ) : (
          <Card>
            <CardTitle>{t('businessDetailsHeading')}</CardTitle>
            <dl className="mt-3 divide-y divide-border/70">
              <ReadOnlyRow label={t('businessDisplayName')} value={profile.displayName} />
              <ReadOnlyRow
                label={t('businessCategory')}
                value={
                  profile.category === BusinessCategory.Other
                    ? profile.categoryCustomLabel
                    : profile.category
                      ? t(CATEGORY_LABEL_KEYS[profile.category])
                      : null
                }
              />
              <ReadOnlyRow label={t('businessDescription')} value={profile.description} />
              <ReadOnlyRow label={t('businessPhone')} value={profile.publicPhone} />
              <ReadOnlyRow label={t('businessWhatsapp')} value={profile.publicWhatsapp} />
              <ReadOnlyRow label={t('businessEmail')} value={profile.businessEmail} />
              <ReadOnlyRow label={t('businessWebsite')} value={profile.website} />
              <ReadOnlyRow label={t('businessCity')} value={profile.governorateCity} />
              <ReadOnlyRow label={t('businessAddress')} value={profile.streetAddress} />
              <ReadOnlyRow label={t('businessMapLink')} value={profile.mapLink} />
              <ReadOnlyRow label={t('workspaceTimezoneLabel')} value={profile.timezone} />
            </dl>
          </Card>
        )}

        <WorkingHoursCard
          profile={profile}
          canEdit={canEdit}
          onSaved={(updated) => {
            setProfile(updated);
          }}
          onConflict={() => setConflict(true)}
          onInsufficientRole={handleInsufficientRole}
        />
      </div>
    </div>
  );
}
