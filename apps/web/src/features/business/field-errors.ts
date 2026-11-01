import { BusinessFieldError } from '@repix/contracts';
import type { MessageKey } from '@/lib/i18n/messages';

const FIELD_ERROR_KEYS: Record<BusinessFieldError, MessageKey> = {
  [BusinessFieldError.DisplayNameLength]: 'errorDisplayNameLength',
  [BusinessFieldError.CategoryRequired]: 'errorCategoryRequired',
  [BusinessFieldError.CustomLabelRequired]: 'errorCustomLabelRequired',
  [BusinessFieldError.TextTooLong]: 'errorTextTooLong',
  [BusinessFieldError.InvalidPhone]: 'errorInvalidPhone',
  [BusinessFieldError.InvalidEmail]: 'errorInvalidEmail',
  [BusinessFieldError.InvalidWebsite]: 'errorInvalidWebsite',
  [BusinessFieldError.InvalidMapLink]: 'errorInvalidMapLink',
  [BusinessFieldError.InvalidLanguage]: 'errorInvalidLanguage',
  [BusinessFieldError.InvalidTimezone]: 'errorInvalidTimezone',
  [BusinessFieldError.InvalidHours]: 'errorInvalidHours',
  [BusinessFieldError.RangeEqual]: 'errorRangeEqual',
  [BusinessFieldError.RangeOverlap]: 'errorRangeOverlap',
  [BusinessFieldError.NextDayOverlap]: 'errorNextDayOverlap',
};

export function fieldErrorKey(code: string | undefined): MessageKey | null {
  if (!code) {
    return null;
  }
  const match = Object.entries(FIELD_ERROR_KEYS).find(([known]) => known === code);
  return match ? match[1] : 'genericError';
}
