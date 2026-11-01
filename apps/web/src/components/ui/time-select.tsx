import { useMemo, type ReactElement } from 'react';
import { formatClock } from '@/lib/format-clock';
import { useLocale } from '@/lib/i18n/locale-provider';
import { Listbox, type ListboxOption } from './listbox';

const STEP_MINUTES = 30;

function toClock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Every half hour of the day, plus the current value when it falls between steps. */
export function timeSlots(current: string): string[] {
  const slots: string[] = [];
  for (let minutes = 0; minutes < 24 * 60; minutes += STEP_MINUTES) {
    slots.push(toClock(minutes));
  }
  if (current && !slots.includes(current)) {
    slots.push(current);
    slots.sort();
  }
  return slots;
}

export interface TimeSelectProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  'aria-label': string;
}

/** A styled time picker: half-hour steps, labelled in the member's locale, with typeahead. */
export function TimeSelect({
  value,
  onChange,
  disabled,
  className,
  'aria-label': ariaLabel,
}: TimeSelectProps): ReactElement {
  const { locale } = useLocale();
  const options = useMemo<ListboxOption<string>[]>(
    () => timeSlots(value).map((slot) => ({ value: slot, label: formatClock(slot, locale) })),
    [value, locale],
  );
  return (
    <Listbox
      size="sm"
      aria-label={ariaLabel}
      value={value}
      options={options}
      disabled={disabled}
      className={className}
      onChange={onChange}
    />
  );
}
