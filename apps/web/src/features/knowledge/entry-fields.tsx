import { KNOWLEDGE_LIMITS, POLICY_KINDS, PRICE_KINDS } from '@repix/contracts';
import type { PriceKind } from '@repix/contracts';
import { useId, type ReactElement } from 'react';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { Textarea } from '@/components/ui/textarea';
import { fieldErrorKey } from '@/lib/field-errors';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { BranchEntryFields, ClosureEntryFields } from './branch-closure-fields';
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
  const prefix = useId();
  const id = (field: string): string => `${prefix}-${field}`;
  const errorKey = (field: string): MessageKey | null =>
    fieldErrorKey(errors[`content.${field}`]?.[0]);
  const control = (field: string) => ({
    id: id(field),
    disabled,
    'aria-invalid': errorKey(field) ? (true as const) : undefined,
    'aria-describedby': errorKey(field) ? `${id(field)}-error` : undefined,
  });
  const helpers = { id, errorKey, control };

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

    case 'branch':
      return (
        <BranchEntryFields
          form={form}
          onChange={onChange}
          errors={errors}
          disabled={disabled}
          helpers={helpers}
        />
      );

    case 'closure':
      return (
        <ClosureEntryFields
          form={form}
          onChange={onChange}
          disabled={disabled}
          branches={branches}
          helpers={helpers}
        />
      );

    default: {
      const unreachable: never = form;
      return unreachable;
    }
  }
}
