/**
 * One normaliser for stored knowledge and customer questions, so spelling differences in Arabic
 * and English do not stop a match (FR-020). Deterministic and dependency-free by design: the F11
 * retriever reuses it.
 */

const DIACRITICS = /[ً-ْٰـ]/g;
const LETTER_VARIANTS: Record<string, string> = {
  أ: 'ا',
  إ: 'ا',
  آ: 'ا',
  ٱ: 'ا',
  ة: 'ه',
  ى: 'ي',
  ؤ: 'و',
  ئ: 'ي',
};
const VARIANT_PATTERN = /[أإآٱةىؤئ]/g;
// A decimal number stays one word ("850.5"); everything else splits on non-letters and non-digits.
const WORD = /\d+(?:\.\d+)?|[\p{L}\p{N}]+/gu;
const ARABIC_WORD = /^[ء-ي]+$/;
// Longest first, so "وال" wins over "ال".
const ARABIC_PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال'];

// Already normalised. Words that carry no meaning for finding an entry.
const STOP_WORDS = new Set([
  // Arabic, including common Egyptian words
  'في',
  'من',
  'الي',
  'علي',
  'عن',
  'هل',
  'ما',
  'ماذا',
  'متي',
  'هو',
  'هي',
  'انا',
  'انت',
  'انتو',
  'احنا',
  'ده',
  'دي',
  'دا',
  'اللي',
  'يا',
  'او',
  'ثم',
  'لو',
  'مع',
  'عند',
  'عندكم',
  'عايز',
  'عاوز',
  'عايزه',
  'ممكن',
  'كم',
  'لي',
  'ليا',
  'بس',
  // English
  'a',
  'an',
  'the',
  'is',
  'are',
  'am',
  'of',
  'for',
  'to',
  'in',
  'on',
  'at',
  'and',
  'or',
  'what',
  'how',
  'do',
  'does',
  'you',
  'your',
  'i',
  'me',
  'my',
  'we',
  'it',
  'this',
  'that',
  'can',
  'with',
  'much',
  'many',
  'there',
  'be',
  'have',
  'has',
  'please',
]);

function stripArabicPrefix(word: string): string {
  if (word.length <= 3 || !ARABIC_WORD.test(word)) {
    return word;
  }
  for (const prefix of ARABIC_PREFIXES) {
    if (word.startsWith(prefix) && word.length - prefix.length >= 2) {
      return word.slice(prefix.length);
    }
  }
  return word;
}

/** Normalised words of `text`, in order. */
export function normalizeWords(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(DIACRITICS, '')
      .replace(VARIANT_PATTERN, (letter) => LETTER_VARIANTS[letter] ?? letter)
      .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
      .replace(/(\d)٫(\d)/g, '$1.$2')
      .match(WORD)
      ?.map(stripArabicPrefix) ?? []
  );
}

/** Normalised text: the words joined by single spaces. */
export function normalizeText(text: string): string {
  return normalizeWords(text).join(' ');
}

// One-letter particles glued to a word: "and", "so", "with", "for", "like" ("لأشمون", "وباديكير").
const ARABIC_PARTICLES = new Set(['و', 'ف', 'ب', 'ل', 'ك']);
const MIN_PARTICLE_WORD = 5;

/** The word without a glued particle, for longer Arabic words only; short words stay whole ("وجه"). */
function withoutParticle(word: string): string | null {
  const first = word.charAt(0);
  return word.length >= MIN_PARTICLE_WORD && ARABIC_WORD.test(word) && ARABIC_PARTICLES.has(first)
    ? word.slice(1)
    : null;
}

/**
 * Text stored as `search_text`: the normalised words plus each longer word without a glued
 * particle, so "باديكير" finds "مانيكير وباديكير". Extra forms only widen matches.
 */
export function indexText(text: string): string {
  const words: string[] = [];
  for (const word of normalizeWords(text)) {
    words.push(word);
    const bare = withoutParticle(word);
    if (bare) {
      words.push(bare);
    }
  }
  return words.join(' ');
}

function isStopWord(word: string): boolean {
  // "وهل", "وفي": a joined "and" in front of a stop word is still a stop word.
  return STOP_WORDS.has(word) || (word.startsWith('و') && STOP_WORDS.has(word.slice(1)));
}

/** Distinct meaningful terms of a question, in order. Single letters are dropped; digits kept. */
export function searchTerms(question: string): string[] {
  const terms: string[] = [];
  for (const word of normalizeWords(question)) {
    const meaningful = /^\d/.test(word) || word.length >= 2;
    if (!meaningful || isStopWord(word)) {
      continue;
    }
    for (const term of [word, withoutParticle(word)]) {
      if (term && !isStopWord(term) && !terms.includes(term)) {
        terms.push(term);
      }
    }
  }
  return terms;
}
