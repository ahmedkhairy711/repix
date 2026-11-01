import { describe, expect, it } from 'vitest';
import { indexText, normalizeText, searchTerms } from './text-normalizer.js';

describe('normalizeText', () => {
  it('folds Arabic letter variants, diacritics, and elongation', () => {
    expect(normalizeText('أسعار')).toBe(normalizeText('اسعار'));
    expect(normalizeText('إقامة')).toBe('اقامه');
    expect(normalizeText('آخر')).toBe('اخر');
    expect(normalizeText('مستشفى')).toBe('مستشفي');
    expect(normalizeText('مُمْتَاز')).toBe('ممتاز');
    expect(normalizeText('جمـــيل')).toBe('جميل');
    expect(normalizeText('مسؤول')).toBe('مسوول');
    expect(normalizeText('شاطئ')).toBe('شاطي');
  });

  it('lowercases English and turns Arabic-Indic digits into Latin digits', () => {
    expect(normalizeText('HydraFacial ٨٥٠ EGP')).toBe('hydrafacial 850 egp');
    expect(normalizeText('۱۲')).toBe('12');
    expect(normalizeText('٨٥٠٫٥ or 1250.75 جنيه.')).toBe('850.5 or 1250.75 جنيه');
  });

  it('strips one leading article or joined preposition from longer Arabic words', () => {
    expect(normalizeText('الإقامة')).toBe('اقامه');
    expect(normalizeText('والأسعار')).toBe('اسعار');
    expect(normalizeText('بالبطاقة')).toBe('بطاقه');
    expect(normalizeText('للحجز')).toBe('حجز');
    // Three letters or fewer stay whole, so short words are not mangled.
    expect(normalizeText('الم')).toBe('الم');
  });

  it('separates words on punctuation and collapses spaces', () => {
    expect(normalizeText('  بكام،   تنظيف-البشرة؟! ')).toBe('بكام تنظيف بشره');
  });
});

describe('indexText', () => {
  it('adds longer Arabic words without a glued particle, leaving short words alone', () => {
    expect(indexText('مانيكير وباديكير')).toBe('مانيكير وباديكير باديكير');
    expect(indexText('التوصيل لأشمون')).toBe('توصيل لاشمون اشمون');
    expect(indexText('وجه ورد')).toBe('وجه ورد');
  });
});

describe('searchTerms', () => {
  it('drops stop words and duplicates and keeps meaningful terms', () => {
    expect(searchTerms('بكام تنظيف البشرة؟ وهل في حجز للبشره')).toEqual([
      'بكام',
      'تنظيف',
      'بشره',
      'حجز',
    ]);
    expect(searchTerms('What is the price of a facial?')).toEqual(['price', 'facial']);
  });

  it('returns nothing for punctuation only', () => {
    expect(searchTerms('؟!...')).toEqual([]);
  });

  it('adds the bare form of a word with a glued particle', () => {
    expect(searchTerms('بتوصلوا لأشمون؟')).toEqual(['بتوصلوا', 'توصلوا', 'لاشمون', 'اشمون']);
  });

  it('keeps digits and single-letter-free words', () => {
    expect(searchTerms('room 12 a')).toEqual(['room', '12']);
  });
});
