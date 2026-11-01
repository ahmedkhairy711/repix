import { BusinessCategory, BusinessFieldError } from '@repix/contracts';
import { isValidEmail, isWebUrl, normalizePhoneNumber } from '@/lib/validation';

export interface ProfileFields {
  displayName: string;
  category: string;
  categoryCustomLabel: string;
  publicPhone: string;
  publicWhatsapp: string;
  businessEmail: string;
  website: string;
  mapLink: string;
}

export type ProfileFieldName = keyof ProfileFields;

/** The first problem with one field, as the same code the API would return, or null. */
export function validateProfileField(
  name: ProfileFieldName,
  form: ProfileFields,
): BusinessFieldError | null {
  const value = form[name].trim();
  switch (name) {
    case 'displayName':
      return value.length < 2 || value.length > 120 ? BusinessFieldError.DisplayNameLength : null;
    case 'category':
      return value ? null : BusinessFieldError.CategoryRequired;
    case 'categoryCustomLabel':
      return form.category === BusinessCategory.Other && !value
        ? BusinessFieldError.CustomLabelRequired
        : null;
    case 'publicPhone':
    case 'publicWhatsapp':
      return value && !normalizePhoneNumber(value) ? BusinessFieldError.InvalidPhone : null;
    case 'businessEmail':
      return value && !isValidEmail(value) ? BusinessFieldError.InvalidEmail : null;
    case 'website':
      return value && !isWebUrl(value) ? BusinessFieldError.InvalidWebsite : null;
    case 'mapLink':
      return value && !isWebUrl(value, { httpsOnly: true })
        ? BusinessFieldError.InvalidMapLink
        : null;
    default: {
      const unreachable: never = name;
      return unreachable;
    }
  }
}

const CHECKED_FIELDS: ProfileFieldName[] = [
  'displayName',
  'category',
  'categoryCustomLabel',
  'publicPhone',
  'publicWhatsapp',
  'businessEmail',
  'website',
  'mapLink',
];

export function validateProfile(form: ProfileFields): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  for (const name of CHECKED_FIELDS) {
    const code = validateProfileField(name, form);
    if (code) {
      errors[name] = [code];
    }
  }
  return errors;
}

export function isProfileField(name: string): name is ProfileFieldName {
  return CHECKED_FIELDS.some((field) => field === name);
}
