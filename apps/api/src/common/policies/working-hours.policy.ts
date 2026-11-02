import { BusinessFieldError, WEEKDAYS } from '@repix/contracts';
import type { DayHours, TimeRange, WeeklyHours } from '@repix/contracts';
import { normalizeDigits } from './phone-number.js';

const MINUTES_PER_DAY = 1440;
const MAX_RANGES_PER_DAY = 2;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export type HoursValidationResult =
  { ok: true; hours: WeeklyHours } | { ok: false; details: Record<string, string[]> };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toMinutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

/** Span in minutes from the start of its own day; an overnight close runs past 1440. */
function toSpan(range: TimeRange): { start: number; end: number } {
  const start = toMinutes(range.open);
  const close = toMinutes(range.close);
  return { start, end: close <= start ? close + MINUTES_PER_DAY : close };
}

function parseRange(value: unknown): TimeRange | null {
  if (!isRecord(value) || typeof value.open !== 'string' || typeof value.close !== 'string') {
    return null;
  }
  const open = normalizeDigits(value.open);
  const close = normalizeDigits(value.close);
  return TIME_PATTERN.test(open) && TIME_PATTERN.test(close) ? { open, close } : null;
}

function parseDay(value: unknown): DayHours | null {
  if (!isRecord(value)) {
    return null;
  }
  if (value.mode === 'closed' || value.mode === 'open24') {
    return { mode: value.mode };
  }
  if (
    value.mode !== 'ranges' ||
    !Array.isArray(value.ranges) ||
    value.ranges.length === 0 ||
    value.ranges.length > MAX_RANGES_PER_DAY
  ) {
    return null;
  }
  const ranges = value.ranges.map(parseRange);
  if (ranges.some((range) => range === null)) {
    return null;
  }
  return { mode: 'ranges', ranges: ranges.filter((range) => range !== null) };
}

function sameDayError(day: DayHours): string | null {
  if (day.mode !== 'ranges') {
    return null;
  }
  if (day.ranges.some((range) => range.open === range.close)) {
    return BusinessFieldError.RangeEqual;
  }
  const [first, second] = day.ranges.map(toSpan);
  if (first && second && first.start < second.end && second.start < first.end) {
    return BusinessFieldError.RangeOverlap;
  }
  return null;
}

function overlapsNextDay(day: DayHours, nextDay: DayHours): boolean {
  if (day.mode !== 'ranges' || nextDay.mode !== 'ranges') {
    return false;
  }
  const spill = Math.max(...day.ranges.map((range) => toSpan(range).end)) - MINUTES_PER_DAY;
  return spill > 0 && nextDay.ranges.some((range) => toMinutes(range.open) < spill);
}

export function validateWeeklyHours(input: unknown): HoursValidationResult {
  const details: Record<string, string[]> = {};
  if (!isRecord(input) || Object.keys(input).some((key) => !WEEKDAYS.some((d) => d === key))) {
    return { ok: false, details: { hours: [BusinessFieldError.InvalidHours] } };
  }

  // Days stay closed until parsed; any day that fails to parse is reported in `details`.
  const parsed: WeeklyHours = {
    sun: { mode: 'closed' },
    mon: { mode: 'closed' },
    tue: { mode: 'closed' },
    wed: { mode: 'closed' },
    thu: { mode: 'closed' },
    fri: { mode: 'closed' },
    sat: { mode: 'closed' },
  };
  for (const weekday of WEEKDAYS) {
    const day = parseDay(input[weekday]);
    if (!day) {
      details[`hours.${weekday}`] = [BusinessFieldError.InvalidHours];
      continue;
    }
    parsed[weekday] = day;
    const error = sameDayError(day);
    if (error) {
      details[`hours.${weekday}`] = [error];
    }
  }

  WEEKDAYS.forEach((weekday, index) => {
    const nextWeekday = WEEKDAYS[(index + 1) % WEEKDAYS.length];
    if (
      nextWeekday &&
      !details[`hours.${weekday}`] &&
      overlapsNextDay(parsed[weekday], parsed[nextWeekday])
    ) {
      details[`hours.${weekday}`] = [BusinessFieldError.NextDayOverlap];
    }
  });

  if (Object.keys(details).length > 0) {
    return { ok: false, details };
  }
  return { ok: true, hours: parsed };
}
