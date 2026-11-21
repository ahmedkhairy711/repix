import { KNOWLEDGE_LIMITS, WEEKDAYS } from '@repix/contracts';
import type { Weekday } from '@repix/contracts';
import type { ReactElement } from 'react';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { Switch } from '@/components/ui/switch';
import { WeeklyHoursEditor } from '@/components/weekly-hours-editor';
import { fieldErrorKey } from '@/lib/field-errors';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import type { EntryForm } from './entry-form';

interface FieldHelpers {
  id: (field: string) => string;
  errorKey: (field: string) => MessageKey | null;
  control: (field: string) => {
    id: string;
    disabled: boolean;
    'aria-invalid': true | undefined;
    'aria-describedby': string | undefined;
  };
}

export function BranchEntryFields({
  form,
  onChange,
  errors,
  disabled,
  helpers,
}: {
  form: Extract<EntryForm, { type: 'branch' }>;
  onChange: (form: EntryForm) => void;
  errors: Record<string, string[]>;
  disabled: boolean;
  helpers: FieldHelpers;
}): ReactElement {
  const { t } = useLocale();
  const { id, errorKey, control } = helpers;
  const hoursErrors: Partial<Record<Weekday, string>> = {};
  for (const weekday of WEEKDAYS) {
    const key = fieldErrorKey(errors[`content.workingHours.${weekday}`]?.[0]);
    if (key) {
      hoursErrors[weekday] = t(key);
    }
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id={id('name')}
          label={t('knowledgeFieldName')}
          errorKey={errorKey('name')}
          required
        >
          <Input
            {...control('name')}
            required
            maxLength={KNOWLEDGE_LIMITS.name.max}
            value={form.name}
            onChange={(event) => onChange({ ...form, name: event.target.value })}
          />
        </FormField>
        <FormField
          id={id('area')}
          label={t('knowledgeFieldArea')}
          errorKey={errorKey('area')}
          required
        >
          <Input
            {...control('area')}
            required
            maxLength={KNOWLEDGE_LIMITS.area.max}
            value={form.area}
            onChange={(event) => onChange({ ...form, area: event.target.value })}
          />
        </FormField>
      </div>
      <FormField
        id={id('streetAddress')}
        label={t('knowledgeFieldStreet')}
        errorKey={errorKey('streetAddress')}
      >
        <Input
          {...control('streetAddress')}
          maxLength={KNOWLEDGE_LIMITS.streetAddress.max}
          value={form.streetAddress}
          onChange={(event) => onChange({ ...form, streetAddress: event.target.value })}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id={id('phone')} label={t('knowledgeFieldPhone')} errorKey={errorKey('phone')}>
          <Input
            {...control('phone')}
            type="tel"
            dir="ltr"
            inputMode="tel"
            value={form.phone}
            onChange={(event) => onChange({ ...form, phone: event.target.value })}
          />
        </FormField>
        <FormField
          id={id('mapLink')}
          label={t('knowledgeFieldMapLink')}
          errorKey={errorKey('mapLink')}
        >
          <Input
            {...control('mapLink')}
            type="url"
            dir="ltr"
            value={form.mapLink}
            onChange={(event) => onChange({ ...form, mapLink: event.target.value })}
          />
        </FormField>
      </div>
      <div className="flex items-center gap-3 rounded-md border border-border/70 p-3">
        <Switch
          checked={form.ownHours}
          disabled={disabled}
          aria-label={t('knowledgeFieldOwnHours')}
          onChange={(ownHours) => onChange({ ...form, ownHours })}
        />
        <span className="text-sm text-foreground">
          {form.ownHours ? t('knowledgeFieldOwnHours') : t('knowledgeSameHours')}
        </span>
      </div>
      {form.ownHours ? (
        <WeeklyHoursEditor
          value={form.hours}
          disabled={disabled}
          errors={hoursErrors}
          onChange={(hours) => onChange({ ...form, hours })}
        />
      ) : null}
    </div>
  );
}

export function ClosureEntryFields({
  form,
  onChange,
  disabled,
  branches,
  helpers,
}: {
  form: Extract<EntryForm, { type: 'closure' }>;
  onChange: (form: EntryForm) => void;
  disabled: boolean;
  branches: readonly { id: string; name: string }[];
  helpers: FieldHelpers;
}): ReactElement {
  const { t } = useLocale();
  const { id, errorKey, control } = helpers;
  return (
    <div className="space-y-4">
      <FormField
        id={id('title')}
        label={t('knowledgeFieldTitle')}
        errorKey={errorKey('title')}
        required
      >
        <Input
          {...control('title')}
          required
          maxLength={KNOWLEDGE_LIMITS.title.max}
          value={form.title}
          onChange={(event) => onChange({ ...form, title: event.target.value })}
        />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField
          id={id('startsOn')}
          label={t('knowledgeFieldStartsOn')}
          errorKey={errorKey('startsOn')}
          required
        >
          <Input
            {...control('startsOn')}
            type="date"
            required
            value={form.startsOn}
            onChange={(event) => onChange({ ...form, startsOn: event.target.value })}
          />
        </FormField>
        <FormField
          id={id('endsOn')}
          label={t('knowledgeFieldEndsOn')}
          errorKey={errorKey('endsOn')}
          required
        >
          <Input
            {...control('endsOn')}
            type="date"
            required
            min={form.startsOn || undefined}
            value={form.endsOn}
            onChange={(event) => onChange({ ...form, endsOn: event.target.value })}
          />
        </FormField>
      </div>
      <FormField
        id={id('branchId')}
        label={t('knowledgeFieldAppliesTo')}
        errorKey={errorKey('branchId')}
      >
        <Listbox
          id={id('branchId')}
          aria-label={t('knowledgeFieldAppliesTo')}
          value={form.branchId || 'all'}
          disabled={disabled}
          options={[
            { value: 'all', label: t('knowledgeWholeBusiness') },
            ...branches.map((branch) => ({ value: branch.id, label: branch.name })),
          ]}
          onChange={(value) => onChange({ ...form, branchId: value === 'all' ? '' : value })}
        />
      </FormField>
    </div>
  );
}
