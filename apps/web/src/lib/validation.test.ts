import { describe, expect, it } from 'vitest';
import { isValidEmail, isWebUrl, normalizePhoneNumber } from './validation';

describe('validation', () => {
  it('normalizes Egyptian and international phone numbers like the API', () => {
    expect(normalizePhoneNumber('010 1234 5678')).toBe('+201012345678');
    expect(normalizePhoneNumber('٠١٠١٢٣٤٥٦٧٨')).toBe('+201012345678');
    expect(normalizePhoneNumber('+44 20 7946 0958')).toBe('+442079460958');
    expect(normalizePhoneNumber('0044 20 7946 0958')).toBe('+442079460958');
    expect(normalizePhoneNumber('12')).toBeNull();
    expect(normalizePhoneNumber('call me')).toBeNull();
  });

  it('accepts real emails and refuses near misses', () => {
    expect(isValidEmail('hello@noorclinic.eg')).toBe(true);
    expect(isValidEmail('hello@noorclinic')).toBe(false);
    expect(isValidEmail('hello noor@clinic.eg')).toBe(false);
  });

  it('requires a full web address, and https where asked', () => {
    expect(isWebUrl('https://noorclinic.eg')).toBe(true);
    expect(isWebUrl('http://noorclinic.eg')).toBe(true);
    expect(isWebUrl('noorclinic.eg')).toBe(false);
    expect(isWebUrl('http://maps.example.com', { httpsOnly: true })).toBe(false);
  });
});
