/**
 * Marks the words in entry text that the search matched. Words are normalised the same way the
 * API does (letter variants, diacritics, a leading article or glued particle), so "البشرة"
 * lights up for the term "بشره".
 */

export interface HighlightPart {
  text: string;
  match: boolean;
  /** Offset in the original text; a stable key for rendering. */
  start: number;
}

const VARIANTS: Record<string, string> = {
  أ: 'ا',
  إ: 'ا',
  آ: 'ا',
  ٱ: 'ا',
  ة: 'ه',
  ى: 'ي',
  ؤ: 'و',
  ئ: 'ي',
};
const PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال'];
const PARTICLES = new Set(['و', 'ف', 'ب', 'ل', 'ك']);
const WORD = /[\p{L}\p{N}ً-ْٰـ]+/gu;

function forms(word: string): string[] {
  const base = word
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآٱةىؤئ]/g, (letter) => VARIANTS[letter] ?? letter);
  const result = [base];
  if (base.length > 3) {
    const prefix = PREFIXES.find((item) => base.startsWith(item) && base.length - item.length >= 2);
    if (prefix) {
      result.push(base.slice(prefix.length));
    }
  }
  if (base.length >= 5 && PARTICLES.has(base.charAt(0))) {
    result.push(base.slice(1));
  }
  return result;
}

export function highlightParts(text: string, terms: readonly string[]): HighlightPart[] {
  if (terms.length === 0) {
    return [{ text, match: false, start: 0 }];
  }
  const parts: HighlightPart[] = [];
  let cursor = 0;
  const push = (part: HighlightPart): void => {
    const last = parts.at(-1);
    if (last && last.match === part.match && !part.match) {
      last.text += part.text;
    } else if (part.text) {
      parts.push(part);
    }
  };
  for (const found of text.matchAll(WORD)) {
    const start = found.index;
    const word = found[0];
    push({ text: text.slice(cursor, start), match: false, start: cursor });
    const match = forms(word).some((form) => terms.some((term) => form.startsWith(term)));
    push({ text: word, match, start });
    cursor = start + word.length;
  }
  push({ text: text.slice(cursor), match: false, start: cursor });
  return parts;
}
