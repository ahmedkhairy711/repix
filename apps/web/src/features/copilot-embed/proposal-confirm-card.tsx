import type { CopilotActionProposalDto } from '@repix/contracts';
import type { ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BoltIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import type { CopilotEmbedCopy } from './copilot-embed-types';
import {
  dateTimeLocalToIso,
  formatHumanDisplayValue,
  isoToDateOnly,
  isoToDateTimeLocal,
  listOptionalSchemaFields,
  resolveSmartFieldMeta,
  type SmartFieldMeta,
} from './copilot-field-format';

interface ProposalConfirmCardProps {
  proposal: CopilotActionProposalDto;
  editedParams: Record<string, string>;
  isEditing: boolean;
  isBusy: boolean;
  isDarkTheme: boolean;
  locale: 'ar' | 'en';
  copy: CopilotEmbedCopy;
  onFieldChange: (fieldKey: string, nextVal: string) => void;
  onAddOptionalField: (fieldKey: string, defaultValue: string, openEditor: boolean) => void;
  onToggleEdit: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}

interface EditableFieldInputProps {
  fieldKey: string;
  fieldVal: string;
  fieldMeta: SmartFieldMeta;
  isDarkTheme: boolean;
  onChange: (nextVal: string) => void;
}

function EditableFieldInput({
  fieldVal,
  fieldMeta,
  isDarkTheme,
  onChange,
}: EditableFieldInputProps): ReactElement {
  if (fieldMeta.inputKind === 'boolean') {
    return (
      <label className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs">
        <span className="font-medium text-foreground">{fieldMeta.label}</span>
        <input
          type="checkbox"
          checked={fieldVal === 'true'}
          onChange={(e) => onChange(e.target.checked ? 'true' : 'false')}
          className="size-4 accent-primary"
        />
      </label>
    );
  }

  return (
    <label className="block space-y-1">
      <span className="block text-xs font-medium text-muted-foreground">
        {fieldMeta.label}
        {fieldMeta.required ? <span className="ms-0.5 text-destructive">*</span> : null}
      </span>
      {fieldMeta.inputKind === 'enum' && fieldMeta.enumOptions.length > 0 ? (
        <select
          value={fieldVal}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        >
          {fieldMeta.enumOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ) : fieldMeta.inputKind === 'textarea' ? (
        <textarea
          rows={2}
          value={fieldVal}
          onChange={(e) => onChange(e.target.value)}
          className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      ) : fieldMeta.inputKind === 'datetime-local' ? (
        <Input
          type="datetime-local"
          dir="ltr"
          value={isoToDateTimeLocal(fieldVal)}
          onChange={(e) => onChange(dateTimeLocalToIso(e.target.value))}
          className={isDarkTheme ? '[color-scheme:dark]' : '[color-scheme:light]'}
        />
      ) : fieldMeta.inputKind === 'date' ? (
        <Input
          type="date"
          dir="ltr"
          value={isoToDateOnly(fieldVal)}
          onChange={(e) => onChange(e.target.value)}
          className={isDarkTheme ? '[color-scheme:dark]' : '[color-scheme:light]'}
        />
      ) : (
        <Input
          type={fieldMeta.inputKind === 'number' ? 'number' : 'text'}
          value={fieldVal}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}

/**
 * Tier 1 action confirmation card: shows a clean 1-click summary with inline
 * enum quick-pick and optional field chips, expanding to full smart inputs on demand.
 */
export function ProposalConfirmCard({
  proposal,
  editedParams,
  isEditing,
  isBusy,
  isDarkTheme,
  locale,
  copy,
  onFieldChange,
  onAddOptionalField,
  onToggleEdit,
  onCancel,
  onConfirm,
}: ProposalConfirmCardProps): ReactElement {
  const entries = Object.entries(editedParams);
  const optionalFields = isEditing
    ? []
    : listOptionalSchemaFields(proposal.previewSchema, new Set(Object.keys(editedParams)), locale);

  return (
    <div className="space-y-3 rounded-xl border border-primary/25 bg-gradient-to-b from-primary/[0.06] to-background/60 p-3 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <BoltIcon aria-hidden="true" className="size-4 text-primary" />
          <span>{copy.confirmTitle}</span>
        </span>
        <Badge variant="outline">{copy.confirmBadge}</Badge>
      </div>

      {isEditing ? (
        <div className="space-y-2.5">
          {entries.map(([fieldKey, fieldVal]) => {
            const fieldMeta = resolveSmartFieldMeta(
              proposal.previewSchema,
              fieldKey,
              fieldVal,
              locale,
            );
            return (
              <EditableFieldInput
                key={fieldKey}
                fieldKey={fieldKey}
                fieldVal={fieldVal}
                fieldMeta={fieldMeta}
                isDarkTheme={isDarkTheme}
                onChange={(nextVal) => onFieldChange(fieldKey, nextVal)}
              />
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          <dl className="divide-y divide-border/55 rounded-xl border border-border/80 bg-background/85 px-3 py-1 text-xs">
            {entries.map(([fieldKey, fieldVal]) => {
              const fieldMeta = resolveSmartFieldMeta(
                proposal.previewSchema,
                fieldKey,
                fieldVal,
                locale,
              );
              return (
                <div key={fieldKey} className="flex items-center justify-between gap-3 py-1.5">
                  <dt className="shrink-0 text-muted-foreground">{fieldMeta.label}</dt>
                  <dd className="min-w-0 font-medium text-foreground">
                    {fieldMeta.inputKind === 'enum' && fieldMeta.enumOptions.length > 0 ? (
                      <select
                        aria-label={fieldMeta.label}
                        value={fieldVal}
                        disabled={isBusy}
                        onChange={(e) => onFieldChange(fieldKey, e.target.value)}
                        className="max-w-[165px] cursor-pointer rounded-md border border-primary/35 bg-primary/10 px-2 py-0.5 text-xs font-medium text-foreground transition-colors hover:border-primary/60 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                      >
                        {fieldMeta.enumOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="block truncate">
                        {formatHumanDisplayValue(fieldVal, locale)}
                      </span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>

          {optionalFields.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {optionalFields.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    onAddOptionalField(opt.key, opt.defaultValue, opt.inputKind !== 'enum')
                  }
                  className="inline-flex items-center rounded-full border border-dashed border-border bg-background/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:bg-primary/10 hover:text-foreground disabled:opacity-50"
                >
                  <span>+ {opt.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <Button type="button" variant="ghost" size="sm" disabled={isBusy} onClick={onToggleEdit}>
          {isEditing ? copy.doneEditAction : copy.editAction}
        </Button>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={isBusy} onClick={onCancel}>
            {copy.cancelAction}
          </Button>
          <Button type="button" size="sm" disabled={isBusy} onClick={onConfirm}>
            {isBusy ? <Spinner /> : null}
            <span>{copy.confirmAction}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
