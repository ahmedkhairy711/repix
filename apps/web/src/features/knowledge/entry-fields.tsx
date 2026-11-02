import { KNOWLEDGE_LIMITS, POLICY_KINDS, PRICE_KINDS, WEEKDAYS } from '@repix/contracts';
import type { PriceKind, Weekday } from '@repix/contracts';
import { useId, type ReactElement } from 'react';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { WeeklyHoursEditor } from '@/components/weekly-hours-editor';
import { fieldErrorKey } from '@/lib/field-errors';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import type { EntryForm } from './entry-form';
import { POLICY_KIND_KEYS } from './knowledge-labels';

const PRICE_KIND_KEYS: Record<PriceKind, MessageKey> = {
  fixed: 'knowledgePriceKindFixed',
  from: 'knowledgePriceKindFrom',
  range: 'knowledgePriceKindRange',
  on_request: 'knowledgePriceKindOnRequest',
};

export interface EntryFieldsProps {
  form: EntryForm;
  onChange: (form: EntryForm) => void;
  /** API field errors, keyed like `content.name`. */
  errors: Record<string, string[]>;
  disabled: boolean;
  /** Active branches a closure can apply to. */
  branches: readonly { id: string; name: string }[];
}

/** The fields for one entry type. Every control is labelled and points to its own error. */
export function EntryFields({
  form,
  onChange,
  errors,
  disabled,
  branches,
}: EntryFieldsProps): ReactElement {
  const { t } = useLocale();
  // Unique per editor, so no label can point at another field on the page.
  const prefix = useId();
  const id = (field: string): string => `${prefix}-${field}`;
  const errorKey = (field: string): MessageKey | null =>
    fieldErrorKey(errors[`content.${field}`]?.[0]);
  const control = (field: string) => ({
    id: id(field),
    disabled,
    'aria-invalid': errorKey(field) ? true : undefined,
    'aria-describedby': errorKey(field) ? `${id(field)}-error` : undefined,
  });

  switch (form.type) {
    case 'service':
      return (
        <div className="space-y-4">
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
          <div className="space-y-1.5">
            <p aria-hidden="true" className="text-sm font-medium text-foreground">
              {t('knowledgeFieldPrice')}
            </p>
            <SegmentedTabs
              label={t('knowledgeFieldPrice')}
              value={form.priceKind}
              options={PRICE_KINDS.map((kind) => ({
                value: kind,
                label: t(PRICE_KIND_KEYS[kind]),
              }))}
              onChange={(priceKind) => onChange({ ...form, priceKind })}
            />
          </div>
          {form.priceKind === 'fixed' || form.priceKind === 'from' ? (
            <FormField
              id={id('price')}
              label={t('knowledgeFieldAmount')}
              errorKey={errorKey('price')}
              required
            >
              <Input
                {...control('price')}
                inputMode="decimal"
                dir="ltr"
                required
                value={form.amount}
                onChange={(event) => onChange({ ...form, amount: event.target.value })}
              />
            </FormField>
          ) : null}
          {form.priceKind === 'range' ? (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-3">
                <FormField id={id('price')} label={t('knowledgeFieldMin')} errorKey={null} required>
                  <Input
                    {...control('price')}
                    inputMode="decimal"
                    dir="ltr"
                    required
                    value={form.min}
                    onChange={(event) => onChange({ ...form, min: event.target.value })}
                  />
                </FormField>
                <FormField
                  id={id('price-max')}
                  label={t('knowledgeFieldMax')}
                  errorKey={null}
                  required
                >
                  <Input
                    {...control('price')}
                    id={id('price-max')}
                    inputMode="decimal"
                    dir="ltr"
                    required
                    value={form.max}
                    onChange={(event) => onChange({ ...form, max: event.target.value })}
                  />
                </FormField>
              </div>
              {errorKey('price') ? (
                <p id={`${id('price')}-error`} role="alert" className="text-sm text-foreground">
                  {t(errorKey('price') ?? 'genericError')}
                </p>
              ) : null}
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id={id('group')}
              label={t('knowledgeFieldGroup')}
              errorKey={errorKey('group')}
              hint={t('knowledgeFieldGroupHint')}
            >
              <Input
                {...control('group')}
                maxLength={KNOWLEDGE_LIMITS.group.max}
                value={form.group}
                onChange={(event) => onChange({ ...form, group: event.target.value })}
              />
            </FormField>
            <FormField
              id={id('durationMinutes')}
              label={t('knowledgeFieldDuration')}
              errorKey={errorKey('durationMinutes')}
            >
              <Input
                {...control('durationMinutes')}
                inputMode="numeric"
                dir="ltr"
                value={form.duration}
                onChange={(event) => onChange({ ...form, duration: event.target.value })}
              />
            </FormField>
          </div>
          <FormField
            id={id('description')}
            label={t('knowledgeFieldDescription')}
            errorKey={errorKey('description')}
          >
            <Textarea
              {...control('description')}
              rows={4}
              maxLength={KNOWLEDGE_LIMITS.description.max}
              value={form.description}
              onChange={(event) => onChange({ ...form, description: event.target.value })}
            />
          </FormField>
        </div>
      );

    case 'faq':
      return (
        <div className="space-y-4">
          <FormField
            id={id('question')}
            label={t('knowledgeFieldQuestion')}
            errorKey={errorKey('question')}
            required
          >
            <Input
              {...control('question')}
              required
              maxLength={KNOWLEDGE_LIMITS.question.max}
              value={form.question}
              onChange={(event) => onChange({ ...form, question: event.target.value })}
            />
          </FormField>
          <FormField
            id={id('answer')}
            label={t('knowledgeFieldAnswer')}
            errorKey={errorKey('answer')}
            required
          >
            <Textarea
              {...control('answer')}
              required
              rows={6}
              maxLength={KNOWLEDGE_LIMITS.answer.max}
              value={form.answer}
              onChange={(event) => onChange({ ...form, answer: event.target.value })}
            />
          </FormField>
        </div>
      );

    case 'policy':
      return (
        <div className="space-y-4">
          <FormField
            id={id('kind')}
            label={t('knowledgeFieldPolicyKind')}
            errorKey={errorKey('kind')}
            required
          >
            <Listbox
              id={id('kind')}
              aria-label={t('knowledgeFieldPolicyKind')}
              value={form.kind}
              disabled={disabled}
              options={POLICY_KINDS.map((kind) => ({
                value: kind,
                label: t(POLICY_KIND_KEYS[kind]),
              }))}
              onChange={(kind) => onChange({ ...form, kind })}
            />
          </FormField>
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
          <FormField
            id={id('body')}
            label={t('knowledgeFieldBody')}
            errorKey={errorKey('body')}
            required
          >
            <Textarea
              {...control('body')}
              required
              rows={8}
              maxLength={KNOWLEDGE_LIMITS.policyBody.max}
              value={form.body}
              onChange={(event) => onChange({ ...form, body: event.target.value })}
            />
          </FormField>
        </div>
      );

    case 'branch': {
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
            <FormField
              id={id('phone')}
              label={t('knowledgeFieldPhone')}
              errorKey={errorKey('phone')}
            >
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

    case 'closure':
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

    default: {
      const unreachable: never = form;
      return unreachable;
    }
  }
}
