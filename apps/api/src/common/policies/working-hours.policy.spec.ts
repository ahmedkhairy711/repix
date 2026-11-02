import { BusinessFieldError } from '@repix/contracts';
import type { DayHours, Weekday } from '@repix/contracts';
import { describe, expect, it } from 'vitest';
import { validateWeeklyHours } from './working-hours.policy.js';

const CLOSED: DayHours = { mode: 'closed' };

function week(overrides: Partial<Record<Weekday, unknown>> = {}): Record<Weekday, unknown> {
  return {
    sun: CLOSED,
    mon: CLOSED,
    tue: CLOSED,
    wed: CLOSED,
    thu: CLOSED,
    fri: CLOSED,
    sat: CLOSED,
    ...overrides,
  };
}

function ranges(...pairs: [string, string][]): DayHours {
  return { mode: 'ranges', ranges: pairs.map(([open, close]) => ({ open, close })) };
}

describe('validateWeeklyHours', () => {
  it('accepts all closed, 24-hour days, split shifts, and overnight ranges', () => {
    expect(validateWeeklyHours(week()).ok).toBe(true);
    const result = validateWeeklyHours(
      week({
        sun: ranges(['10:00', '14:00'], ['18:00', '22:00']),
        mon: { mode: 'open24' },
        sat: ranges(['16:00', '02:00']),
      }),
    );
    expect(result.ok).toBe(true);
  });

  it('normalizes Arabic-Indic digits', () => {
    const result = validateWeeklyHours(week({ sun: ranges(['١٠:٠٠', '١٤:٠٠']) }));
    expect(result).toMatchObject({ ok: true, hours: { sun: ranges(['10:00', '14:00']) } });
  });

  it('rejects equal start and end', () => {
    expect(validateWeeklyHours(week({ sun: ranges(['09:00', '09:00']) }))).toEqual({
      ok: false,
      details: { 'hours.sun': [BusinessFieldError.RangeEqual] },
    });
  });

  it('rejects overlapping ranges in one day', () => {
    expect(
      validateWeeklyHours(week({ tue: ranges(['10:00', '15:00'], ['14:00', '18:00']) })),
    ).toEqual({ ok: false, details: { 'hours.tue': [BusinessFieldError.RangeOverlap] } });
  });

  it('rejects an overnight range overlapping the next day, wrapping Saturday to Sunday', () => {
    expect(
      validateWeeklyHours(
        week({ sat: ranges(['20:00', '03:00']), sun: ranges(['02:00', '06:00']) }),
      ),
    ).toEqual({ ok: false, details: { 'hours.sat': [BusinessFieldError.NextDayOverlap] } });
  });

  it('allows the next day to open exactly when the overnight range closes', () => {
    expect(
      validateWeeklyHours(
        week({ mon: ranges(['20:00', '03:00']), tue: ranges(['03:00', '06:00']) }),
      ).ok,
    ).toBe(true);
  });

  it.each([
    ['a missing day', { sun: CLOSED }],
    ['an unknown day', { ...week(), funday: CLOSED }],
    ['a bad mode', week({ sun: { mode: 'sometimes' } })],
    ['a bad time', week({ sun: ranges(['25:00', '26:00']) })],
    [
      'three ranges',
      week({ sun: ranges(['01:00', '02:00'], ['03:00', '04:00'], ['05:00', '06:00']) }),
    ],
    ['empty ranges', week({ sun: { mode: 'ranges', ranges: [] } })],
    ['a non-object', 'always'],
  ])('rejects %s', (_label, input) => {
    expect(validateWeeklyHours(input).ok).toBe(false);
  });
});
