import type { HTMLAttributes } from 'react';

type Dir = HTMLAttributes<HTMLElement>['dir'];

/**
 * Direction and alignment shared by every text field, so placeholders and text sit on the
 * reading side in Arabic and English:
 * - `auto` follows what is typed, but an empty field would fall back to left-to-right and push
 *   the placeholder to the wrong edge in Arabic, so it keeps the page direction until typing starts.
 * - `ltr` content (phones, links, amounts) stays left-to-right but aligns with its Arabic label.
 */
export function fieldDirection(dir: Dir, value: unknown): { dir: Dir; alignClass: string } {
  const empty = value === undefined || value === null || value === '';
  if (dir === 'auto' && empty) {
    return { dir: undefined, alignClass: '' };
  }
  return { dir, alignClass: dir === 'ltr' ? 'rtl:text-right' : '' };
}
