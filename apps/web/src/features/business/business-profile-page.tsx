import { TenantRole } from '@repix/contracts';
import { useId, useMemo, useState, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { AltArrowLeftIcon, AltArrowRightIcon, RestartIcon } from '@/components/ui/icons';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/features/auth/auth-provider';
import { getTimezoneOptions } from '@/features/workspace/timezone-options';
import { fieldErrorKey } from '@/lib/field-errors';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import {
  BusinessProfileReadOnlyCard,
  BusinessProfileSectionFields,
  FIELD_SECTIONS,
  SECTION_DESC_KEYS,
  SECTION_ICONS,
  SECTION_LABEL_KEYS,
  SECTIONS,
} from './business-profile-sections';
import { OpenStatusLabel } from './open-status-label';
import { useBusinessProfile } from './use-business-profile';
import { WorkingHoursCard } from './working-hours-card';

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
  const { locale, t } = useLocale();
  const formId = useId();
  const timezoneOptions = useMemo(() => getTimezoneOptions(), []);
  const state = useBusinessProfile(workspaceId);

  if (state.loadError) {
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

  if (!state.profile || !state.form) {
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

  const { profile, form } = state;
  const errorKeyFor = (field: string): MessageKey | null =>
    fieldErrorKey(state.fieldErrors[field]?.[0]);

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

  const sectionsWithErrors = new Set(
    Object.keys(state.fieldErrors).flatMap((field) => {
      const owner = FIELD_SECTIONS[field];
      return owner ? [owner] : [];
    }),
  );
  const sectionIndex = SECTIONS.indexOf(state.section);
  const previousSection = SECTIONS[sectionIndex - 1] ?? null;
  const nextSection = SECTIONS[sectionIndex + 1] ?? null;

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

      {state.conflict ? (
        <Alert variant="error">
          <p>{t('businessConflict')}</p>
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={onReload}>
            <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
            <span>{t('businessLoadLatest')}</span>
          </Button>
        </Alert>
      ) : null}

      {canEdit ? (
        <>
          <SegmentedTabs
            layout="scroll"
            label={t('profileSectionsLabel')}
            value={state.section}
            attentionLabel={t('sectionNeedsAttention')}
            options={SECTIONS.map((item) => ({
              value: item,
              label: t(SECTION_LABEL_KEYS[item]),
              icon: SECTION_ICONS[item],
              attention: sectionsWithErrors.has(item),
            }))}
            onChange={state.setSection}
          />

          {state.section === 'hours' ? (
            <WorkingHoursCard
              profile={profile}
              canEdit={canEdit}
              onSaved={state.setProfile}
              onConflict={() => state.setConflict(true)}
              onInsufficientRole={state.handleInsufficientRole}
            />
          ) : (
            <Card key={state.section} className="repix-enter">
              <CardTitle>{t(SECTION_LABEL_KEYS[state.section])}</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                {t(SECTION_DESC_KEYS[state.section])}
              </p>
              <form
                onSubmit={(event) => {
                  void state.handleSubmit(event);
                }}
                noValidate
                className="mt-5 space-y-4"
              >
                <BusinessProfileSectionFields
                  section={state.section}
                  formId={formId}
                  form={form}
                  profile={profile}
                  saving={state.saving}
                  timezoneOptions={timezoneOptions}
                  errorKeyFor={errorKeyFor}
                  onSetField={state.setField}
                  onCheckField={(name) => state.checkField(name)}
                />

                {state.errorMessage ? <Alert variant="error">{state.errorMessage}</Alert> : null}
                {state.saved ? <Alert variant="success">{t('businessSaved')}</Alert> : null}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
                  <div className="flex gap-2">
                    {previousSection ? (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => state.setSection(previousSection)}
                      >
                        <AltArrowLeftIcon aria-hidden="true" className="size-4 rtl:-scale-x-100" />
                        <span>{t('previousSection')}</span>
                      </Button>
                    ) : null}
                    {nextSection ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => state.setSection(nextSection)}
                      >
                        <span>{t('nextSection')}</span>
                        <AltArrowRightIcon aria-hidden="true" className="size-4 rtl:-scale-x-100" />
                      </Button>
                    ) : null}
                  </div>
                  <Button type="submit" disabled={state.saving || state.conflict}>
                    {state.saving ? <Spinner /> : null}
                    <span>{state.saving ? t('savingAction') : t('businessSaveButton')}</span>
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </>
      ) : (
        <div className="grid grid-cols-1 items-start gap-3 lg:gap-4 xl:grid-cols-2">
          <BusinessProfileReadOnlyCard profile={profile} />
          <WorkingHoursCard
            profile={profile}
            canEdit={canEdit}
            onSaved={state.setProfile}
            onConflict={() => state.setConflict(true)}
            onInsufficientRole={state.handleInsufficientRole}
          />
        </div>
      )}
    </div>
  );
}
