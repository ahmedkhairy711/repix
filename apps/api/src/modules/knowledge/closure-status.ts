import type { ClosureStatus } from '@repix/contracts';

/** Today's calendar date (`YYYY-MM-DD`) in an IANA timezone. */
export function todayIn(timezone: string, now: Date = new Date()): string {
  // `en-CA` formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** A `YYYY-MM-DD` date moved by whole days. */
export function addDays(date: string, days: number): string {
  const time = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(time).toISOString().slice(0, 10);
}

/** Dates compare as strings because they share the fixed `YYYY-MM-DD` format. */
export function closureStatus(startsOn: string, endsOn: string, today: string): ClosureStatus {
  if (startsOn > today) {
    return 'upcoming';
  }
  return endsOn < today ? 'past' : 'active';
}
