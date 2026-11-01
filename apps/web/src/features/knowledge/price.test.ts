import { describe, expect, it } from 'vitest';
import { formatPrice, parsePounds, toPoundsInput } from './price';

describe('parsePounds', () => {
  it('reads pounds with up to two decimals, in Latin or Arabic digits', () => {
    expect(parsePounds('850')).toBe(85000);
    expect(parsePounds(' 850.5 ')).toBe(85050);
    expect(parsePounds('٨٥٠٫٧٥')).toBe(85075);
    expect(parsePounds('1,250')).toBe(125000);
  });

  it('rejects anything else', () => {
    expect(parsePounds('')).toBeNull();
    expect(parsePounds('12.345')).toBeNull();
    expect(parsePounds('-5')).toBeNull();
    expect(parsePounds('abc')).toBeNull();
  });
});

describe('toPoundsInput', () => {
  it('shows whole pounds without decimals', () => {
    expect(toPoundsInput(85000)).toBe('850');
    expect(toPoundsInput(85050)).toBe('850.5');
  });
});

// Intl separates the currency with a non-breaking space.
const plain = (...args: Parameters<typeof formatPrice>) => formatPrice(...args).replace(/\s/g, ' ');

describe('formatPrice', () => {
  const labels = { onRequest: 'Price on request', from: 'From {amount}' };

  it('formats each price kind in the locale', () => {
    expect(plain({ kind: 'fixed', amountMinor: 85000 }, 'en', labels)).toBe('EGP 850');
    expect(plain({ kind: 'from', amountMinor: 30000 }, 'en', labels)).toBe('From EGP 300');
    expect(plain({ kind: 'range', minMinor: 30000, maxMinor: 50000 }, 'en', labels)).toBe(
      'EGP 300 – EGP 500',
    );
    expect(plain({ kind: 'on_request' }, 'en', labels)).toBe('Price on request');
    expect(plain({ kind: 'fixed', amountMinor: 85050 }, 'ar', labels)).toContain('٨٥٠');
  });
});
