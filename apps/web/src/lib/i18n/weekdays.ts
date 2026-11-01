import { WEEKDAYS } from '@repix/contracts';
import type { Weekday } from '@repix/contracts';
import type { MessageKey } from './messages';

export const WEEKDAY_LABEL_KEYS: Record<Weekday, MessageKey> = {
  sun: 'weekdaySun',
  mon: 'weekdayMon',
  tue: 'weekdayTue',
  wed: 'weekdayWed',
  thu: 'weekdayThu',
  fri: 'weekdayFri',
  sat: 'weekdaySat',
};

/** Display order only: Saturday first in Arabic, Sunday first in English. */
export function orderedWeekdays(locale: string): readonly Weekday[] {
  return locale === 'ar' ? ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] : WEEKDAYS;
}
