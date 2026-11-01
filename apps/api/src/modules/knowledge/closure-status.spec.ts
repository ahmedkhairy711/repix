import { describe, expect, it } from 'vitest';
import { addDays, closureStatus, todayIn } from './closure-status.js';

describe('todayIn', () => {
  it('uses the workspace timezone, not UTC', () => {
    // 23:30 UTC on 9 June is already 10 June in Cairo (UTC+3 in summer).
    const now = new Date('2026-06-09T23:30:00Z');
    expect(todayIn('Africa/Cairo', now)).toBe('2026-06-10');
    expect(todayIn('UTC', now)).toBe('2026-06-09');
  });
});

describe('addDays', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2026-12-20', 30)).toBe('2027-01-19');
  });
});

describe('closureStatus', () => {
  it.each([
    ['2026-06-11', '2026-06-12', 'upcoming'],
    ['2026-06-10', '2026-06-10', 'active'],
    ['2026-06-01', '2026-06-10', 'active'],
    ['2026-06-01', '2026-06-09', 'past'],
  ] as const)('%s to %s is %s on 2026-06-10', (startsOn, endsOn, expected) => {
    expect(closureStatus(startsOn, endsOn, '2026-06-10')).toBe(expected);
  });
});
