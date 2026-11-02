import { WEEKDAYS } from '@repix/contracts';
import type { DayHours, Weekday, WeeklyHours } from '@repix/contracts';
import { useRef, useState, type ReactElement } from 'react';
import { AddCircleIcon, CopyIcon, TrashBinMinimalisticIcon } from '@/components/ui/icons';
import { Switch } from '@/components/ui/switch';
import { TimeSelect } from '@/components/ui/time-select';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import { orderedWeekdays, WEEKDAY_LABEL_KEYS } from '@/lib/i18n/weekdays';

type TimeRanges = Extract<DayHours, { mode: 'ranges' }>['ranges'];

export const ALL_CLOSED_HOURS: WeeklyHours = {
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
const NO_ERRORS: Partial<Record<Weekday, string>> = {};

export interface WeeklyHoursEditorProps {
  value: WeeklyHours;
  onChange: (hours: WeeklyHours) => void;
  disabled?: boolean;
  /** Translated error per day, shown under that day's row. */
  errors?: Partial<Record<Weekday, string>>;
}

/** Controlled weekly hours rows: a switch per day, half-hour pickers, 24 hours, and copy to all days. */
export function WeeklyHoursEditor({
  value,
  onChange,
  disabled = false,
  errors = NO_ERRORS,
}: WeeklyHoursEditorProps): ReactElement {
  const { locale, t } = useLocale();
  const [copiedFrom, setCopiedFrom] = useState<Weekday | null>(null);
  // Remembers each day's periods while it is closed or open all day, so switching back restores them.
  const lastRanges = useRef<Partial<Record<Weekday, TimeRanges>>>({});

  function updateDay(weekday: Weekday, day: DayHours): void {
    const previous = value[weekday];
    if (previous.mode === 'ranges') {
      lastRanges.current[weekday] = previous.ranges;
    }
    setCopiedFrom(null);
    onChange({ ...value, [weekday]: day });
  }

  function rangesFor(weekday: Weekday): TimeRanges {
    return lastRanges.current[weekday] ?? [DEFAULT_RANGE];
  }

  function setRanges(weekday: Weekday, ranges: TimeRanges): void {
    updateDay(weekday, { mode: 'ranges', ranges });
  }

  function copyToAllDays(source: Weekday): void {
    haptic('success');
    const next = { ...value };
    for (const weekday of WEEKDAYS) {
      next[weekday] = value[source];
    }
    onChange(next);
    setCopiedFrom(source);
  }

  return (
    <>
      <ul className="divide-y divide-border/70">
        {orderedWeekdays(locale).map((weekday) => {
          const day = value[weekday];
          const dayLabel = t(WEEKDAY_LABEL_KEYS[weekday]);
          const dayError = errors[weekday];
          const isOpen = day.mode !== 'closed';
          return (
            <li
              key={weekday}
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto]"
            >
              <div className="col-start-1 row-start-1 flex h-9 items-center gap-3">
                <Switch
                  checked={isOpen}
                  disabled={disabled}
                  aria-label={t('hoursOpenOn').replace('{day}', dayLabel)}
                  onChange={(open) =>
                    open
                      ? setRanges(weekday, rangesFor(weekday))
                      : updateDay(weekday, { mode: 'closed' })
                  }
                />
                <span
                  className={
                    isOpen
                      ? 'text-sm font-medium text-foreground'
                      : 'text-sm font-medium text-muted-foreground'
                  }
                >
                  {dayLabel}
                </span>
              </div>

              <div className="col-span-2 row-start-2 flex min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
                {day.mode === 'closed' ? (
                  <p className="flex h-9 items-center text-sm text-muted-foreground">
                    {t('hoursModeClosed')}
                  </p>
                ) : null}

                {day.mode === 'open24' ? (
                  <p className="flex h-9 items-center text-sm text-foreground">
                    {t('hoursOpenAllDay')}
                  </p>
                ) : null}

                {day.mode === 'ranges' ? (
                  <div className="space-y-2">
                    {day.ranges.map((range, index) => {
                      const period = String(index + 1);
                      return (
                        <div
                          key={index === 0 ? 'first' : 'second'}
                          className="flex items-center gap-2"
                        >
                          <TimeSelect
                            aria-label={t('hoursOpensAt')
                              .replace('{day}', dayLabel)
                              .replace('{period}', period)}
                            value={range.open}
                            disabled={disabled}
                            className="w-28"
                            onChange={(open) =>
                              setRanges(
                                weekday,
                                day.ranges.map((item, position) =>
                                  position === index ? { ...item, open } : item,
                                ),
                              )
                            }
                          />
                          <span aria-hidden="true" className="text-muted-foreground">
                            –
                          </span>
                          <TimeSelect
                            aria-label={t('hoursClosesAt')
                              .replace('{day}', dayLabel)
                              .replace('{period}', period)}
                            value={range.close}
                            disabled={disabled}
                            className="w-28"
                            onChange={(close) =>
                              setRanges(
                                weekday,
                                day.ranges.map((item, position) =>
                                  position === index ? { ...item, close } : item,
                                ),
                              )
                            }
                          />
                          {index === 0 && day.ranges.length === 1 ? (
                            <IconAction
                              label={`${t('hoursAddPeriod')} ${dayLabel}`}
                              disabled={disabled}
                              onClick={() => {
                                haptic('tap');
                                setRanges(weekday, [...day.ranges, SECOND_RANGE]);
                              }}
                            >
                              <AddCircleIcon aria-hidden="true" className="size-4.5" />
                            </IconAction>
                          ) : null}
                          {index === 1 ? (
                            <IconAction
                              label={`${t('hoursRemovePeriod')} ${dayLabel}`}
                              disabled={disabled}
                              onClick={() => setRanges(weekday, day.ranges.slice(0, 1))}
                            >
                              <TrashBinMinimalisticIcon
                                aria-hidden="true"
                                className="size-4.5 text-error"
                              />
                            </IconAction>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              {isOpen ? (
                <div className="col-start-2 row-start-1 flex h-9 items-center gap-1 sm:col-start-3">
                  <button
                    type="button"
                    aria-pressed={day.mode === 'open24'}
                    aria-label={t('hoursAllDayFor').replace('{day}', dayLabel)}
                    disabled={disabled}
                    onClick={() =>
                      day.mode === 'open24'
                        ? setRanges(weekday, rangesFor(weekday))
                        : updateDay(weekday, { mode: 'open24' })
                    }
                    className={
                      day.mode === 'open24'
                        ? 'repix-press inline-flex h-8 items-center rounded-pill border border-primary bg-primary/10 px-3 text-xs font-medium text-primary disabled:opacity-50'
                        : 'repix-press inline-flex h-8 items-center rounded-pill border border-transparent px-3 text-xs font-medium text-muted-foreground transition-colors duration-(--duration-base) hover:bg-muted hover:text-foreground disabled:opacity-50'
                    }
                  >
                    {t('hoursModeOpen24')}
                  </button>
                  <IconAction
                    label={t('hoursCopyToAll').replace('{day}', dayLabel)}
                    disabled={disabled}
                    onClick={() => copyToAllDays(weekday)}
                  >
                    <CopyIcon aria-hidden="true" className="size-4.5" />
                  </IconAction>
                </div>
              ) : null}

              {dayError ? (
                <p role="alert" className="col-span-2 text-sm text-foreground sm:col-start-2">
                  {dayError}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

      <p aria-live="polite" className="mt-3 min-h-5 text-sm text-muted-foreground">
        {copiedFrom ? t('hoursCopied').replace('{day}', t(WEEKDAY_LABEL_KEYS[copiedFrom])) : null}
      </p>
    </>
  );
}

function IconAction({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactElement;
}): ReactElement {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="repix-press inline-flex size-9 shrink-0 items-center justify-center rounded-xs text-muted-foreground transition-colors duration-(--duration-base) hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  );
}
