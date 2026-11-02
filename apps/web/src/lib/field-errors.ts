import { BusinessFieldError, KnowledgeFieldError } from '@repix/contracts';
import type { MessageKey } from '@/lib/i18n/messages';

/** Field error codes from the API, shared by every form, mapped to translated messages. */
const FIELD_ERROR_KEYS: Record<BusinessFieldError | KnowledgeFieldError, MessageKey> = {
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
  [KnowledgeFieldError.InvalidContent]: 'genericError',
  [KnowledgeFieldError.TextLength]: 'errorKnowledgeTextLength',
  [KnowledgeFieldError.InvalidKind]: 'errorKnowledgeInvalidKind',
  [KnowledgeFieldError.InvalidPrice]: 'errorKnowledgeInvalidPrice',
  [KnowledgeFieldError.PriceRangeOrder]: 'errorKnowledgePriceRangeOrder',
  [KnowledgeFieldError.InvalidDuration]: 'errorKnowledgeInvalidDuration',
  [KnowledgeFieldError.InvalidDate]: 'errorKnowledgeInvalidDate',
  [KnowledgeFieldError.DateOrder]: 'errorKnowledgeDateOrder',
  [KnowledgeFieldError.DateSpan]: 'errorKnowledgeDateSpan',
};

export function fieldErrorKey(code: string | undefined): MessageKey | null {
  if (!code) {
    return null;
  }
  const match = Object.entries(FIELD_ERROR_KEYS).find(([known]) => known === code);
  return match ? match[1] : 'genericError';
}
