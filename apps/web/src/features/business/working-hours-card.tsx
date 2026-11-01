import { AuthErrorCode, WEEKDAYS } from '@repix/contracts';
import type { BusinessProfileDto, DayHours, Weekday, WeeklyHours } from '@repix/contracts';
import { useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { AddCircleIcon, TrashBinMinimalisticIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import { businessApi } from './business-api';
import { fieldErrorKey } from './field-errors';
import { formatClock, WEEKDAY_LABEL_KEYS } from './open-status-label';

type DayMode = DayHours['mode'];

const ALL_CLOSED: WeeklyHours = {
  sun: { mode: 'closed' },
  mon: { mode: 'closed' },
  tue: { mode: 'closed' },
  wed: { mode: 'closed' },
  thu: { mode: 'closed' },
  fri: { mode: 'closed' },
  sat: { mode: 'closed' },
};

const DEFAULT_RANGE = { open: '10:00', close: '18:00' };
const SECOND_RANGE = { open: '19:00', close: '22:00' };

/** Display order only: Saturday first in Arabic, Sunday first in English. */
export function orderedWeekdays(locale: string): readonly Weekday[] {
  return locale === 'ar' ? ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] : WEEKDAYS;
}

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
  const [hours, setHours] = useState<WeeklyHours>(profile.workingHours ?? ALL_CLOSED);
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

  const modeOptions: { value: DayMode; label: string }[] = [
    { value: 'closed', label: t('hoursModeClosed') },
    { value: 'ranges', label: t('hoursModeRanges') },
    { value: 'open24', label: t('hoursModeOpen24') },
  ];

  function updateDay(weekday: Weekday, day: DayHours): void {
    setSaved(false);
    setHours((current) => ({ ...current, [weekday]: day }));
  }

  function changeMode(weekday: Weekday, mode: DayMode): void {
    updateDay(weekday, mode === 'ranges' ? { mode, ranges: [DEFAULT_RANGE] } : { mode });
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
        <div className="divide-y divide-border/70">
          {orderedWeekdays(locale).map((weekday) => {
            const day = hours[weekday];
            const dayLabel = t(WEEKDAY_LABEL_KEYS[weekday]);
            const dayErrorKey = fieldErrorKey(dayErrors[`hours.${weekday}`]?.[0]);
            return (
              <div key={weekday} className="py-3 first:pt-0">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[6rem_minmax(0,1fr)] sm:items-start sm:gap-x-3">
                  <p className="text-sm font-medium text-foreground sm:pt-2.5">{dayLabel}</p>
                  <Listbox
                    aria-label={`${t('hoursModeLabel')} ${dayLabel}`}
                    value={day.mode}
                    options={modeOptions}
                    disabled={saving}
                    className="sm:max-w-48"
                    onChange={(mode) => changeMode(weekday, mode)}
                  />
                  {day.mode === 'ranges' ? (
                    // Times get their own line under the mode, so they keep a readable width.
                    <div className="space-y-2 sm:col-start-2">
                      {day.ranges.map((range, index) => (
                        <div
                          key={index === 0 ? 'first' : 'second'}
                          // Every row keeps the delete column, so both periods line up exactly.
                          className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.25rem] items-center gap-2"
                          dir="ltr"
                        >
                          <Input
                            type="time"
                            aria-label={`${dayLabel} ${t('hoursOpensLabel')} ${String(index + 1)}`}
                            value={range.open}
                            disabled={saving}
                            className="min-w-0 px-2.5"
                            onChange={(event) =>
                              updateDay(weekday, {
                                mode: 'ranges',
                                ranges: day.ranges.map((item, position) =>
                                  position === index ? { ...item, open: event.target.value } : item,
                                ),
                              })
                            }
                          />
                          <Input
                            type="time"
                            aria-label={`${dayLabel} ${t('hoursClosesLabel')} ${String(index + 1)}`}
                            value={range.close}
                            disabled={saving}
                            className="min-w-0 px-2.5"
                            onChange={(event) =>
                              updateDay(weekday, {
                                mode: 'ranges',
                                ranges: day.ranges.map((item, position) =>
                                  position === index
                                    ? { ...item, close: event.target.value }
                                    : item,
                                ),
                              })
                            }
                          />
                          {index === 1 ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`${t('hoursRemovePeriod')} ${dayLabel}`}
                              disabled={saving}
                              className="w-9 px-0"
                              onClick={() =>
                                updateDay(weekday, {
                                  mode: 'ranges',
                                  ranges: day.ranges.slice(0, 1),
                                })
                              }
                            >
                              <TrashBinMinimalisticIcon
                                aria-hidden="true"
                                className="repix-icon-pop size-4 text-error"
                              />
                            </Button>
                          ) : (
                            <span aria-hidden="true" />
                          )}
                        </div>
                      ))}
                      {day.ranges.length === 1 ? (
                        <button
                          type="button"
                          aria-label={`${t('hoursAddPeriod')} ${dayLabel}`}
                          disabled={saving}
                          onClick={() => {
                            haptic('tap');
                            updateDay(weekday, {
                              mode: 'ranges',
                              ranges: [...day.ranges, SECOND_RANGE],
                            });
                          }}
                          className="repix-press inline-flex min-h-9 items-center gap-1.5 rounded-xs text-xs font-medium text-primary hover:underline"
                        >
                          <AddCircleIcon aria-hidden="true" className="repix-icon-spin size-4" />
                          <span>{t('hoursAddPeriod')}</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                {dayErrorKey ? (
                  <p role="alert" className="mt-1.5 text-sm text-foreground">
                    {t(dayErrorKey)}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="mt-4 space-y-3">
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
