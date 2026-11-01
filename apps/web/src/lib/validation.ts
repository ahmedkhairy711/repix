/**
 * Client-side checks that mirror the API's rules, so mistakes show while typing.
 * The API stays the authority; keep these in step with
 * `apps/api/src/modules/businesses/phone-number.ts` and the profile DTO.
 */

const EGYPT_COUNTRY_CODE = '20';
const E164_PATTERN = /^\+[1-9]\d{7,14}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Converts Arabic-Indic and Eastern Arabic-Indic digits to ASCII digits. */
function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

/** An E.164 number, defaulting to Egypt, or null when the input cannot be one. */
export function normalizePhoneNumber(input: string): string | null {
  const compact = normalizeDigits(input).replace(/[\s\-().]/g, '');
  let candidate: string;
  if (compact.startsWith('+')) {
    candidate = compact;
  } else if (compact.startsWith('00')) {
    candidate = `+${compact.slice(2)}`;
  } else if (compact.startsWith('0')) {
    candidate = `+${EGYPT_COUNTRY_CODE}${compact.slice(1)}`;
  } else {
    candidate = `+${EGYPT_COUNTRY_CODE}${compact}`;
  }
  return E164_PATTERN.test(candidate) ? candidate : null;
}

export function isValidEmail(value: string): boolean {
  return value.length <= 255 && EMAIL_PATTERN.test(value.trim());
}

export function isWebUrl(value: string, { httpsOnly = false } = {}): boolean {
  const url = URL.parse(value.trim());
  if (!url || !url.hostname.includes('.')) {
    return false;
  }
  return httpsOnly
    ? url.protocol === 'https:'
    : url.protocol === 'https:' || url.protocol === 'http:';
}
