import type { CopilotActionProposalDto } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AltArrowDownIcon, CheckIcon, VerifiedCheckIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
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
 * Human-centric Tier 1 action confirmation card:
 * - Clear confirmation question ("هل أُنفّذ هذه التغييرات؟") & safety explanation
 * - Collapsible numbered step box (`1`) with circular progress indicator and checklist rows (`○` -> `✓`)
 * - Footer with prominent green confirm button, cancel/edit controls, and "لم يتغير شيء بعد" shield notice.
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
  const [collapsed, setCollapsed] = useState(false);
  const entries = Object.entries(editedParams);
  const optionalFields = isEditing
    ? []
    : listOptionalSchemaFields(proposal.previewSchema, new Set(Object.keys(editedParams)), locale);

  const actionDisplayName =
    locale === 'ar'
      ? proposal.displayNameAr || proposal.displayNameEn
      : proposal.displayNameEn || proposal.displayNameAr;

  return (
    <div className="space-y-3 rounded-2xl border border-border/90 bg-card p-3.5 shadow-xs">
      {/* Human confirmation header + safety explanation (matches Image 4) */}
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-foreground">{copy.confirmQuestion}</h4>
          <Badge variant="outline">{copy.confirmTitle}</Badge>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">{copy.confirmSafetyNote}</p>
      </div>

      {/* Collapsible numbered action step card (matches Image 4 & Image 1) */}
      <div className="overflow-hidden rounded-xl border border-border/75 bg-muted/35">
        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="relative flex size-6 shrink-0 items-center justify-center">
              <svg
                viewBox="0 0 28 28"
                className={cn('absolute inset-0 size-full -rotate-90', isBusy && 'animate-spin')}
                style={isBusy ? { animationDuration: '1.8s' } : undefined}
              >
                <circle
                  cx="14"
                  cy="14"
                  r="11.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  className="text-border"
                />
                {isBusy ? (
                  <circle
                    cx="14"
                    cy="14"
                    r="11.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeDasharray="24 48"
                    className="text-foreground"
                  />
                ) : null}
              </svg>
              <span className="text-[11px] font-bold text-foreground tabular-nums">1</span>
            </span>
            <span className="truncate text-xs font-bold text-foreground">{actionDisplayName}</span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {entries.length > 0 ? (
              <span
                dir="ltr"
                className="font-mono text-[11px] font-medium text-muted-foreground tabular-nums"
              >
                {isBusy
                  ? `${String(entries.length)}/${String(entries.length)}`
                  : String(entries.length)}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
            >
              <AltArrowDownIcon
                aria-hidden="true"
                className={cn(
                  'size-3.5 transition-transform duration-200',
                  !collapsed && 'rotate-180',
                )}
              />
            </button>
          </div>
        </div>

        {!collapsed ? (
          <div className="border-t border-border/50 px-3 py-2.5">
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
              <div className="space-y-2.5">
                <dl className="space-y-1.5 border-s-2 border-border/75 ps-3 text-xs">
                  {entries.map(([fieldKey, fieldVal]) => {
                    const fieldMeta = resolveSmartFieldMeta(
                      proposal.previewSchema,
                      fieldKey,
                      fieldVal,
                      locale,
                    );
                    return (
                      <div
                        key={fieldKey}
                        className="flex items-center justify-between gap-2.5 py-1"
                      >
                        <dt className="flex shrink-0 items-center gap-2 text-muted-foreground">
                          {isBusy ? (
                            <CheckIcon aria-hidden="true" className="size-3.5 text-success" />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="size-3.5 shrink-0 rounded-full border-2 border-muted-foreground/40"
                            />
                          )}
                          <span>{fieldMeta.label}</span>
                        </dt>
                        <dd className="min-w-0 font-semibold text-foreground">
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
                            <span className="block truncate underline decoration-border/70 underline-offset-4">
                              {formatHumanDisplayValue(fieldVal, locale)}
                            </span>
                          )}
                        </dd>
                      </div>
                    );
                  })}
                </dl>

                {optionalFields.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {optionalFields.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          onAddOptionalField(opt.key, opt.defaultValue, opt.inputKind !== 'enum')
                        }
                        className="inline-flex items-center rounded-full border border-dashed border-border bg-background/80 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:bg-primary/10 hover:text-foreground disabled:opacity-50"
                      >
                        <span>+ {opt.label}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* Footer row: Shield "Nothing changed yet" notice + Confirm / Cancel / Edit buttons (matches Image 4) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          <VerifiedCheckIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
          <span>{isBusy ? copy.applyingChangesNow : copy.nothingChangedYet}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBusy}
            onClick={onToggleEdit}
            className="rounded-full px-2.5 text-xs"
          >
            {isEditing ? copy.doneEditAction : copy.editAction}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={onCancel}
            className="rounded-full px-3.5 text-xs"
          >
            {copy.cancelAction}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isBusy}
            onClick={onConfirm}
            className="rounded-full bg-success px-4 text-xs font-bold text-white hover:bg-success/90"
          >
            {isBusy ? <Spinner /> : null}
            <span>{copy.confirmAction}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
