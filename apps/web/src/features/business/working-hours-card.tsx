import { AuthErrorCode, WEEKDAYS } from '@repix/contracts';
import type { BusinessProfileDto, Weekday, WeeklyHours } from '@repix/contracts';
import { useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ALL_CLOSED_HOURS, WeeklyHoursEditor } from '@/components/weekly-hours-editor';
import { Spinner } from '@/components/ui/spinner';
import { formatClock } from '@/lib/format-clock';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import { orderedWeekdays, WEEKDAY_LABEL_KEYS } from '@/lib/i18n/weekdays';
import { businessApi } from './business-api';
import { fieldErrorKey } from '@/lib/field-errors';

export interface WorkingHoursCardProps {
  profile: BusinessProfileDto;
  canEdit: boolean;
  onSaved: (profile: BusinessProfileDto) => void;
  onConflict: () => void;
  onInsufficientRole: () => void;
}

export function WorkingHoursCard({
  profile,
  canEdit,
  onSaved,
  onConflict,
  onInsufficientRole,
}: WorkingHoursCardProps): ReactElement {
  const { locale, t } = useLocale();
  const [hours, setHours] = useState<WeeklyHours>(profile.workingHours ?? ALL_CLOSED_HOURS);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dayErrors, setDayErrors] = useState<Record<string, string[]>>({});

  // The onboarding checklist links here, and the card mounts only after data loads.
  useEffect(() => {
    if (window.location.hash === '#hours') {
      document.getElementById('hours')?.scrollIntoView?.();
    }
  }, []);

  const dayErrorMessages: Partial<Record<Weekday, string>> = {};
  for (const weekday of WEEKDAYS) {
    const key = fieldErrorKey(dayErrors[`hours.${weekday}`]?.[0]);
    if (key) {
      dayErrorMessages[weekday] = t(key);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setSaved(false);
    setErrorMessage(null);
    setDayErrors({});
    try {
      const updated = await businessApi.updateHours(profile.workspaceId, {
        expectedHoursVersion: profile.hoursVersion,
        hours,
      });
      haptic('success');
      setSaved(true);
      onSaved(updated);
    } catch (error: unknown) {
      haptic('error');
      if (error instanceof ApiClientError) {
        if (error.code === AuthErrorCode.BusinessProfileVersionConflict) {
          onConflict();
          return;
        }
        if (error.code === AuthErrorCode.InsufficientRole) {
          onInsufficientRole();
          return;
        }
        if (error.code === AuthErrorCode.ValidationError && error.details) {
          setDayErrors(error.details);
          setErrorMessage(t('errorFixFields'));
          return;
        }
      }
      setErrorMessage(t('genericError'));
    } finally {
      setSaving(false);
    }
  }

  if (!canEdit) {
    return (
      <Card id="hours">
        <CardTitle>{t('hoursHeading')}</CardTitle>
        {profile.workingHours ? (
          <dl className="mt-4 divide-y divide-border/70">
            {orderedWeekdays(locale).map((weekday) => {
              const day = hours[weekday];
              return (
                <div key={weekday} className="flex justify-between gap-4 py-2.5 text-sm">
                  <dt className="font-medium text-foreground">{t(WEEKDAY_LABEL_KEYS[weekday])}</dt>
                  <dd className="text-end text-muted-foreground">
                    {day.mode === 'closed' ? t('hoursModeClosed') : null}
                    {day.mode === 'open24' ? t('hoursModeOpen24') : null}
                    {day.mode === 'ranges'
                      ? day.ranges
                          .map(
                            (range) =>
                              `${formatClock(range.open, locale)} - ${formatClock(range.close, locale)}`,
                          )
                          .join(', ')
                      : null}
                  </dd>
                </div>
              );
            })}
          </dl>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">{t('hoursNotSet')}</p>
        )}
      </Card>
    );
  }

  return (
    <Card id="hours">
      <CardTitle>{t('hoursHeading')}</CardTitle>
      <CardDescription>
        {t('hoursSubtitle').replace('{timezone}', profile.timezone)}
      </CardDescription>

      <form
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        noValidate
        className="mt-4"
      >
        <WeeklyHoursEditor
          value={hours}
          disabled={saving}
          errors={dayErrorMessages}
          onChange={(next) => {
            setSaved(false);
            setHours(next);
          }}
        />

        <div className="mt-2 space-y-3">
          {errorMessage ? <Alert variant="error">{errorMessage}</Alert> : null}
          {saved ? <Alert variant="success">{t('hoursSaved')}</Alert> : null}
          <Button type="submit" disabled={saving}>
            {saving ? <Spinner /> : null}
            <span>{saving ? t('savingAction') : t('hoursSaveButton')}</span>
          </Button>
        </div>
      </form>
    </Card>
  );
}
