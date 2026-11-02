import type { ServicePrice } from '@repix/contracts';

/** Pounds as typed by a person (Latin or Arabic digits) to integer piastres, or null. */
export function parsePounds(input: string): number | null {
  const normalized = input
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٫]/g, '.')
    .replace(/[,٬\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  return Math.round(Number(normalized) * 100);
}

/** Piastres back to an editable pounds string. */
export function toPoundsInput(minor: number): string {
  return String(minor / 100);
}

function money(minor: number, locale: string): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    style: 'currency',
    currency: 'EGP',
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(minor / 100);
}

export function formatPrice(
  price: ServicePrice,
  locale: string,
  labels: { onRequest: string; from: string },
): string {
  switch (price.kind) {
    case 'fixed':
      return money(price.amountMinor, locale);
    case 'from':
      return labels.from.replace('{amount}', money(price.amountMinor, locale));
    case 'range':
      return `${money(price.minMinor, locale)} – ${money(price.maxMinor, locale)}`;
    case 'on_request':
      return labels.onRequest;
    default: {
      const unreachable: never = price;
      return unreachable;
    }
  }
}
