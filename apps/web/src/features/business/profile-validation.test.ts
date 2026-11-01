import { describe, expect, it } from 'vitest';
import { validateProfile } from './profile-validation';

const valid = {
  displayName: 'Noor Clinic',
  category: 'clinic_medical',
  categoryCustomLabel: '',
  publicPhone: '010 1234 5678',
  publicWhatsapp: '',
  businessEmail: 'hello@noorclinic.eg',
  website: 'https://noorclinic.eg',
  mapLink: '',
};

describe('validateProfile', () => {
  it('accepts a valid profile and leaves optional fields optional', () => {
    expect(validateProfile(valid)).toEqual({});
  });

  it('reports each invalid field with the API error code', () => {
    expect(
      validateProfile({
        ...valid,
        displayName: ' N ',
        category: 'other',
        publicWhatsapp: '123',
        businessEmail: 'hello@clinic',
        website: 'noorclinic.eg',
        mapLink: 'http://maps.example.com',
      }),
    ).toEqual({
      displayName: ['DISPLAY_NAME_LENGTH'],
      categoryCustomLabel: ['CUSTOM_LABEL_REQUIRED'],
      publicWhatsapp: ['INVALID_PHONE'],
      businessEmail: ['INVALID_EMAIL'],
      website: ['INVALID_WEBSITE'],
      mapLink: ['INVALID_MAP_LINK'],
    });
    expect(validateProfile({ ...valid, category: '' })).toEqual({
      category: ['CATEGORY_REQUIRED'],
    });
  });
});
