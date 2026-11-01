import type { DayHours, Weekday, WeeklyHours } from '@repix/contracts';
import { describe, expect, it } from 'vitest';
import { computeOpenStatus } from './open-status';

const ranges = (...pairs: [string, string][]): DayHours => ({
  mode: 'ranges',
  ranges: pairs.map(([open, close]) => ({ open, close })),
});

function week(overrides: Partial<Record<Weekday, DayHours>> = {}): WeeklyHours {
  const closed: DayHours = { mode: 'closed' };
  return {
    sun: closed,
    mon: closed,
    tue: closed,
    wed: closed,
    thu: closed,
    fri: closed,
    sat: closed,
    ...overrides,
  };
}

const SPLIT = ranges(['10:00', '14:00'], ['18:00', '22:00']);
const REFERENCE = week({
  sun: SPLIT,
  mon: SPLIT,
  tue: SPLIT,
  wed: SPLIT,
  thu: SPLIT,
  sat: ranges(['16:00', '02:00']),
});

// 2026-11-01 is a Sunday. UTC keeps wall-clock values obvious in these cases.
const utc = (day: number, time: string): Date => new Date(`2026-11-0${String(day)}T${time}:00Z`);

describe('computeOpenStatus', () => {
  it.each([
    ['inside a split shift', utc(2, '11:00'), { state: 'open', closesAt: '14:00' }],
    [
      'between split shifts',
      utc(2, '15:00'),
      { state: 'closed', opensAt: '18:00', opensOn: 'mon' },
    ],
    ['at the exact closing minute', utc(2, '14:00'), expect.objectContaining({ state: 'closed' })],
    ['at the exact opening minute', utc(2, '18:00'), { state: 'open', closesAt: '22:00' }],
    ['on a closed Friday', utc(6, '12:00'), { state: 'closed', opensAt: '16:00', opensOn: 'sat' }],
    ['Saturday night overnight', utc(7, '23:00'), { state: 'open', closesAt: '02:00' }],
    ['after midnight into Sunday', utc(1, '01:30'), { state: 'open', closesAt: '02:00' }],
    [
      'after the overnight range closes',
      utc(1, '02:30'),
      { state: 'closed', opensAt: '10:00', opensOn: 'sun' },
    ],
  ])('%s', (_label, now, expected) => {
    expect(computeOpenStatus(REFERENCE, now, 'UTC')).toEqual(expected);
  });

  it('reports closed with no next opening when every day is closed', () => {
    expect(computeOpenStatus(week(), utc(2, '12:00'), 'UTC')).toEqual({
      state: 'closed_indefinitely',
    });
  });

  it('runs a 24-hour day through to the next closing time', () => {
    const hours = week({ mon: { mode: 'open24' }, tue: ranges(['00:00', '05:00']) });
    expect(computeOpenStatus(hours, utc(2, '12:00'), 'UTC')).toEqual({
      state: 'open',
      closesAt: '05:00',
    });
  });

  it('reports always open when all seven days are 24 hours', () => {
    const open24: DayHours = { mode: 'open24' };
    const hours = week({
      sun: open24,
      mon: open24,
      tue: open24,
      wed: open24,
      thu: open24,
      fri: open24,
      sat: open24,
    });
    expect(computeOpenStatus(hours, utc(4, '03:00'), 'UTC')).toEqual({ state: 'always_open' });
  });

  it('applies the same wall-clock hours in a different timezone', () => {
    const hours = week({ mon: ranges(['10:00', '14:00']) });
    // 09:00 UTC Monday: 09:00 in UTC (closed), 11:00 or 12:00 in Cairo (open).
    const now = utc(2, '09:00');
    expect(computeOpenStatus(hours, now, 'UTC').state).toBe('closed');
    expect(computeOpenStatus(hours, now, 'Africa/Cairo').state).toBe('open');
  });
});
