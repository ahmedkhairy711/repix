const EGYPT_COUNTRY_CODE = '20';
const E164_PATTERN = /^\+[1-9]\d{7,14}$/;

/** Converts Arabic-Indic and Eastern Arabic-Indic digits to ASCII digits. */
export function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

/** Returns an E.164 number, defaulting to Egypt, or null when the input cannot be one. */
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
