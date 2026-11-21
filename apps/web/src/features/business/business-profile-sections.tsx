import { BusinessCategory, LanguageCode } from '@repix/contracts';
import type { BusinessProfileDto } from '@repix/contracts';
import type { ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Card, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import {
  ClockCircleIcon,
  GlobalIcon,
  MapPointIcon,
  PhoneIcon,
  ShopIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { Textarea } from '@/components/ui/textarea';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';

export const DESCRIPTION_LIMIT = 500;
export const SECTIONS = ['basics', 'contact', 'location', 'region', 'hours'] as const;
export type BusinessSection = (typeof SECTIONS)[number];

export const SECTION_LABEL_KEYS: Record<BusinessSection, MessageKey> = {
  basics: 'sectionBasics',
  contact: 'sectionContact',
  location: 'sectionLocation',
  region: 'sectionRegion',
  hours: 'sectionHours',
};

export const SECTION_ICONS: Record<BusinessSection, typeof ShopIcon> = {
  basics: ShopIcon,
  contact: PhoneIcon,
  location: MapPointIcon,
  region: GlobalIcon,
  hours: ClockCircleIcon,
};

export const SECTION_DESC_KEYS: Record<BusinessSection, MessageKey> = {
  basics: 'sectionBasicsDesc',
  contact: 'sectionContactDesc',
  location: 'sectionLocationDesc',
  region: 'sectionRegionDesc',
  hours: 'sectionHoursDesc',
};

export const FIELD_SECTIONS: Record<string, BusinessSection> = {
  displayName: 'basics',
  category: 'basics',
  categoryCustomLabel: 'basics',
  description: 'basics',
  publicPhone: 'contact',
  publicWhatsapp: 'contact',
  businessEmail: 'contact',
  website: 'contact',
  governorateCity: 'location',
  streetAddress: 'location',
  mapLink: 'location',
  defaultLanguage: 'region',
  timezone: 'region',
};

export const CATEGORY_LABEL_KEYS: Record<BusinessCategory, MessageKey> = {
  [BusinessCategory.ClinicMedical]: 'categoryClinic',
  [BusinessCategory.BeautySalon]: 'categoryBeauty',
  [BusinessCategory.ApparelRetail]: 'categoryApparel',
  [BusinessCategory.RestaurantCafe]: 'categoryRestaurant',
  [BusinessCategory.EducationTraining]: 'categoryEducation',
  [BusinessCategory.RealEstate]: 'categoryRealEstate',
  [BusinessCategory.Services]: 'categoryServices',
  [BusinessCategory.Other]: 'categoryOther',
};

export interface BusinessFormState {
  displayName: string;
  category: BusinessCategory | '';
  categoryCustomLabel: string;
  description: string;
  defaultLanguage: LanguageCode;
  timezone: string;
  publicPhone: string;
  publicWhatsapp: string;
  businessEmail: string;
  website: string;
  governorateCity: string;
  streetAddress: string;
  mapLink: string;
}

export type BusinessTextField = Exclude<keyof BusinessFormState, 'category' | 'defaultLanguage'>;

export function firstSectionWithError(errors: Record<string, string[]>): BusinessSection | null {
  const sections = new Set(Object.keys(errors).map((field) => FIELD_SECTIONS[field]));
  return SECTIONS.find((item) => sections.has(item)) ?? null;
}

export function toBusinessFormState(profile: BusinessProfileDto): BusinessFormState {
  return {
    displayName: profile.displayName,
    category: profile.category ?? '',
    categoryCustomLabel: profile.categoryCustomLabel ?? '',
    description: profile.description ?? '',
    defaultLanguage: profile.defaultLanguage,
    timezone: profile.timezone,
    publicPhone: profile.publicPhone ?? '',
    publicWhatsapp: profile.publicWhatsapp ?? '',
    businessEmail: profile.businessEmail ?? '',
    website: profile.website ?? '',
    governorateCity: profile.governorateCity ?? '',
    streetAddress: profile.streetAddress ?? '',
    mapLink: profile.mapLink ?? '',
  };
}

function ReadOnlyRow({ label, value }: { label: string; value: string | null }): ReactElement {
  return (
    <div className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:justify-between sm:gap-6">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm font-medium break-words text-foreground sm:text-end">
        {value ?? '-'}
      </dd>
    </div>
  );
}

export function BusinessProfileReadOnlyCard({
  profile,
}: {
  profile: BusinessProfileDto;
}): ReactElement {
  const { t } = useLocale();
  const categoryValue =
    profile.category === BusinessCategory.Other
      ? profile.categoryCustomLabel
      : profile.category
        ? t(CATEGORY_LABEL_KEYS[profile.category])
        : null;

  return (
    <Card>
      <CardTitle>{t('businessDetailsHeading')}</CardTitle>
      <dl className="mt-3 divide-y divide-border/70">
        <ReadOnlyRow label={t('businessDisplayName')} value={profile.displayName} />
        <ReadOnlyRow label={t('businessCategory')} value={categoryValue} />
        <ReadOnlyRow label={t('businessDescription')} value={profile.description} />
        <ReadOnlyRow label={t('businessPhone')} value={profile.publicPhone} />
        <ReadOnlyRow label={t('businessWhatsapp')} value={profile.publicWhatsapp} />
        <ReadOnlyRow label={t('businessEmail')} value={profile.businessEmail} />
        <ReadOnlyRow label={t('businessWebsite')} value={profile.website} />
        <ReadOnlyRow label={t('businessCity')} value={profile.governorateCity} />
        <ReadOnlyRow label={t('businessAddress')} value={profile.streetAddress} />
        <ReadOnlyRow label={t('businessMapLink')} value={profile.mapLink} />
        <ReadOnlyRow label={t('workspaceTimezoneLabel')} value={profile.timezone} />
      </dl>
    </Card>
  );
}

interface SectionFieldsProps {
  section: Exclude<BusinessSection, 'hours'>;
  formId: string;
  form: BusinessFormState;
  profile: BusinessProfileDto;
  saving: boolean;
  timezoneOptions: string[];
  errorKeyFor: (field: string) => MessageKey | null;
  onSetField: <K extends keyof BusinessFormState>(key: K, value: BusinessFormState[K]) => void;
  onCheckField: (name: string) => void;
}

export function BusinessProfileSectionFields({
  section,
  formId,
  form,
  profile,
  saving,
  timezoneOptions,
  errorKeyFor,
  onSetField,
  onCheckField,
}: SectionFieldsProps): ReactElement {
  const { t } = useLocale();
  const inputId = (name: string): string => `${formId}-${name}`;
  const fieldProps = (name: BusinessTextField) => ({
    id: inputId(name),
    value: form[name],
    disabled: saving,
    'aria-invalid': errorKeyFor(name) ? true : undefined,
    'aria-describedby': errorKeyFor(name) ? `${inputId(name)}-error` : undefined,
    onChange: (event: { target: { value: string } }) => onSetField(name, event.target.value),
    onBlur: () => onCheckField(name),
  });

  if (section === 'basics') {
    const categoryOptions = Object.values(BusinessCategory).map((value) => ({
      value,
      label: t(CATEGORY_LABEL_KEYS[value]),
    }));
    return (
      <>
        <FormField
          id={inputId('displayName')}
          label={t('businessDisplayName')}
          required
          errorKey={errorKeyFor('displayName')}
        >
          <Input {...fieldProps('displayName')} required />
        </FormField>
        <FormField
          id={inputId('category')}
          label={t('businessCategory')}
          errorKey={errorKeyFor('category')}
          required
        >
          <Listbox
            id={inputId('category')}
            value={form.category}
            placeholder={t('businessCategoryPlaceholder')}
            options={categoryOptions}
            disabled={saving}
            onChange={(value) => onSetField('category', value)}
          />
        </FormField>
        {form.category === BusinessCategory.Other ? (
          <FormField
            id={inputId('categoryCustomLabel')}
            label={t('businessCategoryCustom')}
            errorKey={errorKeyFor('categoryCustomLabel')}
          >
            <Input {...fieldProps('categoryCustomLabel')} maxLength={60} />
          </FormField>
        ) : null}
        <FormField
          id={inputId('description')}
          label={t('businessDescription')}
          errorKey={errorKeyFor('description')}
        >
          <Textarea
            id={inputId('description')}
            value={form.description}
            disabled={saving}
            rows={3}
            maxLength={DESCRIPTION_LIMIT}
            onChange={(event) => onSetField('description', event.target.value)}
          />
          <p className="text-end text-xs text-muted-foreground tabular-nums" dir="ltr">
            {`${String(form.description.length)} / ${String(DESCRIPTION_LIMIT)}`}
          </p>
        </FormField>
      </>
    );
  }

  if (section === 'contact') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField
          id={inputId('publicPhone')}
          label={t('businessPhone')}
          errorKey={errorKeyFor('publicPhone')}
        >
          <Input {...fieldProps('publicPhone')} type="tel" dir="ltr" placeholder="010 1234 5678" />
        </FormField>
        <FormField
          id={inputId('publicWhatsapp')}
          label={t('businessWhatsapp')}
          hint={t('hintWhatsappNumber')}
          errorKey={errorKeyFor('publicWhatsapp')}
        >
          <Input
            {...fieldProps('publicWhatsapp')}
            type="tel"
            dir="ltr"
            placeholder="010 1234 5678"
          />
        </FormField>
        <FormField
          id={inputId('businessEmail')}
          label={t('businessEmail')}
          errorKey={errorKeyFor('businessEmail')}
        >
          <Input {...fieldProps('businessEmail')} type="email" dir="ltr" />
        </FormField>
        <FormField
          id={inputId('website')}
          label={t('businessWebsite')}
          errorKey={errorKeyFor('website')}
        >
          <Input {...fieldProps('website')} dir="ltr" placeholder="https://" />
        </FormField>
      </div>
    );
  }

  if (section === 'location') {
    return (
      <>
        <FormField
          id={inputId('governorateCity')}
          label={t('businessCity')}
          errorKey={errorKeyFor('governorateCity')}
        >
          <Input {...fieldProps('governorateCity')} maxLength={120} />
        </FormField>
        <FormField
          id={inputId('streetAddress')}
          label={t('businessAddress')}
          errorKey={errorKeyFor('streetAddress')}
        >
          <Input {...fieldProps('streetAddress')} maxLength={250} />
        </FormField>
        <FormField
          id={inputId('mapLink')}
          label={t('businessMapLink')}
          hint={t('hintMapLink')}
          errorKey={errorKeyFor('mapLink')}
        >
          <Input {...fieldProps('mapLink')} dir="ltr" placeholder="https://" />
        </FormField>
      </>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField
          id={inputId('defaultLanguage')}
          label={t('workspaceLanguageLabel')}
          errorKey={errorKeyFor('defaultLanguage')}
        >
          <Listbox
            id={inputId('defaultLanguage')}
            value={form.defaultLanguage}
            disabled={saving}
            options={[
              { value: LanguageCode.Arabic, label: t('langArabic') },
              { value: LanguageCode.English, label: t('langEnglish') },
            ]}
            onChange={(value) => onSetField('defaultLanguage', value)}
          />
        </FormField>
        <FormField
          id={inputId('timezone')}
          label={t('workspaceTimezoneLabel')}
          errorKey={errorKeyFor('timezone')}
          hint={t('hintTimezone')}
        >
          <Listbox
            id={inputId('timezone')}
            value={form.timezone}
            disabled={saving}
            options={[...new Set([profile.timezone, ...timezoneOptions])].map((zone) => ({
              value: zone,
              label: zone,
            }))}
            onChange={(value) => onSetField('timezone', value)}
          />
        </FormField>
      </div>
      {form.timezone !== profile.timezone && profile.workingHours ? (
        <Alert variant="info">{t('businessTimezoneNotice')}</Alert>
      ) : null}
    </>
  );
}
