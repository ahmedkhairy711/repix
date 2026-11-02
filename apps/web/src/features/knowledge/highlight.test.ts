import { describe, expect, it } from 'vitest';
import { highlightParts as withOffsets } from './highlight';

const highlightParts = (text: string, terms: string[]) =>
  withOffsets(text, terms).map(({ text: part, match }) => ({ text: part, match }));

describe('highlightParts', () => {
  it('marks words whose normalised form starts with a matched term', () => {
    expect(highlightParts('تنظيف البشرة العميق', ['تنظيف', 'بشره'])).toEqual([
      { text: 'تنظيف', match: true },
      { text: ' ', match: false },
      { text: 'البشرة', match: true },
      { text: ' العميق', match: false },
    ]);
  });

  it('is case-insensitive and keeps punctuation', () => {
    expect(highlightParts('Facial, deep.', ['facial'])).toEqual([
      { text: 'Facial', match: true },
      { text: ', deep.', match: false },
    ]);
  });

  it('returns the text unmarked without terms', () => {
    expect(highlightParts('نص', [])).toEqual([{ text: 'نص', match: false }]);
  });
});
