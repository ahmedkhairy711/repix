import { BusinessFieldError, KnowledgeFieldError } from '@repix/contracts';
import { describe, expect, it } from 'vitest';
import { searchTextFor, validateEntry } from './knowledge-content.policy.js';

const SERVICE = {
  name: '  تنظيف بشرة  ',
  description: '',
  group: null,
  durationMinutes: 60,
  price: { kind: 'fixed', amountMinor: 85000 },
};

const CLOSED_WEEK = Object.fromEntries(
  ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((day) => [day, { mode: 'closed' }]),
);

describe('validateEntry', () => {
  it('accepts a service, trims text, and turns blank optional text into null', () => {
    const result = validateEntry('service', { ...SERVICE, extra: 'ignored' });
    expect(result).toEqual({
      ok: true,
      entry: {
        type: 'service',
        content: {
          name: 'تنظيف بشرة',
          description: null,
          group: null,
          durationMinutes: 60,
          price: { kind: 'fixed', amountMinor: 85000 },
        },
      },
    });
  });

  it('rejects bad service fields with field codes', () => {
    const result = validateEntry('service', {
      name: 'x',
      description: 'a'.repeat(1001),
      group: null,
      durationMinutes: 0,
      price: { kind: 'range', minMinor: 500, maxMinor: 100 },
    });
    expect(result).toEqual({
      ok: false,
      details: {
        'content.name': [KnowledgeFieldError.TextLength],
        'content.description': [KnowledgeFieldError.TextLength],
        'content.durationMinutes': [KnowledgeFieldError.InvalidDuration],
        'content.price': [KnowledgeFieldError.PriceRangeOrder],
      },
    });
  });

  it.each([
    { kind: 'fixed', amountMinor: -1 },
    { kind: 'fixed', amountMinor: 1.5 },
    { kind: 'from', amountMinor: 1_000_000_001 },
    { kind: 'free' },
    null,
  ])('rejects the price %j', (price) => {
    const result = validateEntry('service', { ...SERVICE, price });
    expect(result.ok).toBe(false);
  });

  it('accepts price on request with no amount', () => {
    const result = validateEntry('service', {
      ...SERVICE,
      price: { kind: 'on_request', amountMinor: 5 },
    });
    expect(result.ok && result.entry.content).toMatchObject({ price: { kind: 'on_request' } });
  });

  it('validates FAQ and policy lengths and kinds', () => {
    expect(validateEntry('faq', { question: 'Hi?', answer: '' })).toEqual({
      ok: false,
      details: {
        'content.question': [KnowledgeFieldError.TextLength],
        'content.answer': [KnowledgeFieldError.TextLength],
      },
    });
    expect(
      validateEntry('policy', { kind: 'refunds', title: 'Returns', body: 'Within 14 days.' }),
    ).toEqual({
      ok: false,
      details: { 'content.kind': [KnowledgeFieldError.InvalidKind] },
    });
  });

  it('validates a branch with the shared phone and hours rules', () => {
    const result = validateEntry('branch', {
      name: 'فرع شبين',
      area: 'شبين الكوم',
      streetAddress: null,
      mapLink: 'http://maps.example.com',
      phone: '123',
      workingHours: {
        ...CLOSED_WEEK,
        sun: { mode: 'ranges', ranges: [{ open: '10:00', close: '10:00' }] },
      },
    });
    expect(result).toEqual({
      ok: false,
      details: {
        'content.mapLink': [BusinessFieldError.InvalidMapLink],
        'content.phone': [BusinessFieldError.InvalidPhone],
        'content.workingHours.sun': [BusinessFieldError.RangeEqual],
      },
    });
  });

  it('normalises a branch phone to E.164 and keeps null hours', () => {
    const result = validateEntry('branch', {
      name: 'فرع شبين',
      area: 'شبين الكوم',
      streetAddress: '',
      mapLink: null,
      phone: '٠١٠١٢٣٤٥٦٧٨',
      workingHours: null,
    });
    expect(result.ok && result.entry.content).toMatchObject({
      phone: '+201012345678',
      workingHours: null,
      streetAddress: null,
    });
  });

  it('validates closure dates', () => {
    const base = { title: 'عيد الأضحى', branchId: null };
    expect(
      validateEntry('closure', { ...base, startsOn: '2026-02-30', endsOn: '2026-03-01' }),
    ).toEqual({
      ok: false,
      details: { 'content.startsOn': [KnowledgeFieldError.InvalidDate] },
    });
    expect(
      validateEntry('closure', { ...base, startsOn: '2026-06-10', endsOn: '2026-06-09' }),
    ).toEqual({
      ok: false,
      details: { 'content.endsOn': [KnowledgeFieldError.DateOrder] },
    });
    expect(
      validateEntry('closure', { ...base, startsOn: '2026-01-01', endsOn: '2027-01-03' }),
    ).toEqual({
      ok: false,
      details: { 'content.endsOn': [KnowledgeFieldError.DateSpan] },
    });
    expect(
      validateEntry('closure', {
        ...base,
        branchId: 'not-a-uuid',
        startsOn: '2026-06-09',
        endsOn: '2026-06-09',
      }),
    ).toEqual({
      ok: false,
      details: { 'content.branchId': [KnowledgeFieldError.InvalidContent] },
    });
    expect(
      validateEntry('closure', { ...base, startsOn: '2026-06-09', endsOn: '2026-06-12' }).ok,
    ).toBe(true);
  });

  it('rejects content that is not an object', () => {
    expect(validateEntry('faq', 'text')).toEqual({
      ok: false,
      details: { content: [KnowledgeFieldError.InvalidContent] },
    });
  });
});

describe('searchTextFor', () => {
  it('normalises service text with price words and pounds', () => {
    const text = searchTextFor({
      type: 'service',
      content: {
        name: 'تنظيف البشرة',
        description: 'Deep cleansing',
        group: 'الوجه',
        durationMinutes: 60,
        price: { kind: 'fixed', amountMinor: 85050 },
      },
    });
    expect(text).toContain('تنظيف بشره');
    expect(text).toContain('deep cleansing');
    expect(text).toContain('850.5');
    expect(text).toContain('بكام');
  });

  it('adds policy kind words in both languages', () => {
    const text = searchTextFor({
      type: 'policy',
      content: { kind: 'cancellation', title: 'سياسة', body: 'قبلها بيوم' },
    });
    expect(text).toContain('cancel');
    expect(text).toContain('غي');
  });

  it('includes the branch name for a closure', () => {
    const text = searchTextFor(
      {
        type: 'closure',
        content: {
          title: 'إجازة العيد',
          startsOn: '2026-06-09',
          endsOn: '2026-06-12',
          branchId: 'b',
        },
      },
      { branchName: 'فرع شبين' },
    );
    expect(text).toContain('اجازه عيد');
    expect(text).toContain('فرع شبين');
  });
});
