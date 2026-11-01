import { WEEKDAYS } from '@repix/contracts';
import type { Weekday, WeeklyHours } from '@repix/contracts';

const MINUTES_PER_DAY = 1440;
const MINUTES_PER_WEEK = MINUTES_PER_DAY * 7;

export type OpenStatus =
  | { state: 'always_open' }
  | { state: 'open'; closesAt: string }
  | { state: 'closed'; opensAt: string; opensOn: Weekday }
  | { state: 'closed_indefinitely' };

interface Interval {
  start: number;
  end: number;
}

function toMinutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

function toClock(minutes: number): string {
  const inDay = minutes % MINUTES_PER_DAY;
  const hours = String(Math.floor(inDay / 60)).padStart(2, '0');
  const mins = String(inDay % 60).padStart(2, '0');
  return `${hours}:${mins}`;
}

function weekdayAt(minutes: number): Weekday {
  const index = Math.floor(minutes / MINUTES_PER_DAY) % WEEKDAYS.length;
  return WEEKDAYS[index] ?? 'sun';
}

/** Merged open intervals over three weeks, so the middle week sees across both of its edges. */
function buildIntervals(hours: WeeklyHours): Interval[] {
  const week: Interval[] = WEEKDAYS.flatMap((weekday, index) => {
    const dayStart = index * MINUTES_PER_DAY;
    const day = hours[weekday];
    if (day.mode === 'closed') {
      return [];
    }
    if (day.mode === 'open24') {
      return [{ start: dayStart, end: dayStart + MINUTES_PER_DAY }];
    }
    return day.ranges.map((range) => {
      const open = toMinutes(range.open);
      const close = toMinutes(range.close);
      return {
        start: dayStart + open,
        end: dayStart + (close <= open ? close + MINUTES_PER_DAY : close),
      };
    });
  });

  const all = [-1, 0, 1]
    .flatMap((offset) =>
      week.map(({ start, end }) => ({
        start: start + offset * MINUTES_PER_WEEK,
        end: end + offset * MINUTES_PER_WEEK,
      })),
    )
    .toSorted((a, b) => a.start - b.start);

  const merged: Interval[] = [];
  for (const interval of all) {
    const last = merged.at(-1);
    if (last && interval.start <= last.end) {
      last.end = Math.max(last.end, interval.end);
    } else {
      merged.push({ ...interval });
    }
  }
  return merged;
}

/** Minutes since Sunday 00:00 in the given timezone, using the rules in effect at `now`. */
function minutesIntoWeek(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: string): string => parts.find((item) => item.type === type)?.value ?? '';
  const dayIndex = WEEKDAYS.findIndex((day) => day === part('weekday').toLowerCase().slice(0, 3));
  return (
    Math.max(dayIndex, 0) * MINUTES_PER_DAY + Number(part('hour')) * 60 + Number(part('minute'))
  );
}

export function computeOpenStatus(hours: WeeklyHours, now: Date, timeZone: string): OpenStatus {
  const intervals = buildIntervals(hours);
  if (intervals.length === 0) {
    return { state: 'closed_indefinitely' };
  }

  const current = minutesIntoWeek(now, timeZone);
  const active = intervals.find(({ start, end }) => start <= current && current < end);
  if (active) {
    return active.end - active.start >= MINUTES_PER_WEEK
      ? { state: 'always_open' }
      : { state: 'open', closesAt: toClock(active.end) };
  }

  const next = intervals.find(({ start }) => start > current);
  if (!next) {
    return { state: 'closed_indefinitely' };
  }
  return { state: 'closed', opensAt: toClock(next.start), opensOn: weekdayAt(next.start) };
}
