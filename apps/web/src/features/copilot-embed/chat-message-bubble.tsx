import type { CopilotActionProposalDto, CopilotFormFillItemDto } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { RepixMark } from '@/components/brand/repix-logo';
import { Badge } from '@/components/ui/badge';
import {
  AltArrowDownIcon,
  CheckCircleIcon,
  CheckIcon,
  CloseCircleIcon,
  CopyIcon,
  RestartIcon,
  ShieldUserIcon,
  StarsMinimalisticIcon,
} from '@/components/ui/icons';
import { cn } from '@/lib/utils';
import {
  extractResultFields,
  type ChatMessage,
  type CopilotEmbedCopy,
} from './copilot-embed-types';
import { localizeFieldLabel } from './copilot-field-format';
import { CopilotMarkdown } from './copilot-markdown';
import { FormFillCard } from './form-fill-card';
import { ProposalConfirmCard } from './proposal-confirm-card';

interface ChatMessageBubbleProps {
  message: ChatMessage;
  locale: 'ar' | 'en';
  copy: CopilotEmbedCopy;
  isDarkTheme: boolean;
  streaming: boolean;
  isCopied: boolean;
  busyExecutionId: string | null;
  editedParamsByExecution: Record<string, Record<string, string>>;
  editingProposalIds: Record<string, boolean>;
  onNavigate: (path: string) => void;
  onSelectClarification: (prompt: string) => void;
  onCopy: (messageId: string, text: string) => void;
  onRetry?: () => void;
  onUpdateField: (executionId: string, fieldKey: string, nextVal: string) => void;
  onAddOptionalField: (
    executionId: string,
    fieldKey: string,
    defaultValue: string,
    openEditor: boolean,
  ) => void;
  onToggleEdit: (executionId: string) => void;
  onCancelProposal: (messageId: string) => void;
  onConfirmProposal: (messageId: string, proposal: CopilotActionProposalDto) => void;
  onApplyFormFill: (messageId: string, fields: CopilotFormFillItemDto[]) => Promise<void>;
}

function ThumbIcon({ direction }: { direction: 'up' | 'down' }): ReactElement {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn('size-3.5', direction === 'down' && 'rotate-180')}
    >
      <path d="M6 9.5V16.5H3.8C3.36 16.5 3 16.14 3 15.7V10.3C3 9.86 3.36 9.5 3.8 9.5H6ZM6 9.5L9.2 4.1C9.55 3.52 10.3 3.35 10.86 3.74C11.27 4.02 11.46 4.53 11.35 5.01L10.5 8.5H15.1C16.05 8.5 16.75 9.39 16.53 10.32L15.33 15.32C15.17 16.01 14.55 16.5 13.84 16.5H6" />
    </svg>
  );
}

export function ChatMessageBubble({
  message,
  locale,
  copy,
  isDarkTheme,
  streaming,
  isCopied,
  busyExecutionId,
  editedParamsByExecution,
  editingProposalIds,
  onNavigate,
  onSelectClarification,
  onCopy,
  onRetry,
  onUpdateField,
  onAddOptionalField,
  onToggleEdit,
  onCancelProposal,
  onConfirmProposal,
  onApplyFormFill,
}: ChatMessageBubbleProps): ReactElement {
  const [summaryCollapsed, setSummaryCollapsed] = useState(false);
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[84%] rounded-2xl rounded-ee-xs bg-muted/75 px-4 py-2.5 text-[13.5px] font-medium leading-relaxed text-foreground shadow-2xs">
          <p className="whitespace-pre-wrap break-words">{message.text}</p>
        </div>
      </div>
    );
  }

  const resultFields = extractResultFields(message.resultData, locale);
  const hasCompletedActionCard =
    message.statusTone === 'success' && (Boolean(message.actionSlug) || resultFields.length > 0);
  const completedActionTitle = message.actionSlug
    ? localizeFieldLabel(message.actionSlug, null, locale)
    : copy.completedLabel;

  return (
    <div className="group flex items-start gap-2.5">
      <div
        aria-hidden="true"
        className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 shadow-2xs"
      >
        <RepixMark className="h-3.5" decorative />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div
          className={cn(
            'space-y-2.5 rounded-2xl rounded-ss-xs border px-3.5 py-3 shadow-2xs transition-colors',
            message.statusTone === 'error'
              ? 'border-destructive/40 bg-destructive/[0.05]'
              : 'border-border bg-card',
          )}
        >
          {/* Collapsible Completed Action Summary Card (matches Image 5) */}
          {hasCompletedActionCard ? (
            <div className="overflow-hidden rounded-xl border border-border/80 bg-muted/35">
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-success text-white">
                    <CheckIcon aria-hidden="true" className="size-3" />
                  </span>
                  <span className="truncate text-xs font-bold text-foreground">
                    {completedActionTitle}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="inline-flex items-center rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
                    {copy.doneShortBadge}
                  </span>
                  {resultFields.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSummaryCollapsed((prev) => !prev)}
                      className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
                    >
                      <AltArrowDownIcon
                        aria-hidden="true"
                        className={cn(
                          'size-3.5 transition-transform duration-200',
                          !summaryCollapsed && 'rotate-180',
                        )}
                      />
                    </button>
                  ) : null}
                </div>
              </div>

              {!summaryCollapsed && resultFields.length > 0 ? (
                <dl className="divide-y divide-border/45 border-t border-border/50 px-3 py-1.5 text-xs">
                  {resultFields.map((field) => (
                    <div key={field.label} className="flex items-center justify-between gap-3 py-1">
                      <dt className="shrink-0 text-[11px] text-muted-foreground">{field.label}</dt>
                      <dd className="truncate font-semibold text-foreground underline decoration-border/70 underline-offset-4">
                        {field.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
          ) : resultFields.length > 0 ? (
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-xl border border-border/75 bg-muted/45 px-3 py-2 text-xs">
              {resultFields.map((field) => (
                <div key={field.label} className="min-w-0">
                  <dt className="truncate text-[11px] capitalize text-muted-foreground">
                    {field.label}
                  </dt>
                  <dd className="truncate font-medium text-foreground">{field.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          <CopilotMarkdown content={message.text} locale={locale} onNavigate={onNavigate} />

          {message.clarificationOptions && message.clarificationOptions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {message.clarificationOptions.map((opt) => (
                <button
                  key={`${opt.label}:${opt.prompt}`}
                  type="button"
                  disabled={streaming}
                  onClick={() => onSelectClarification(opt.prompt)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/10 px-3 py-1.5 text-xs font-medium text-foreground shadow-2xs transition-all hover:-translate-y-0.5 hover:border-primary hover:bg-primary/20 disabled:opacity-50"
                >
                  <StarsMinimalisticIcon aria-hidden="true" className="size-3 text-primary" />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          ) : null}

          {message.proposal ? (
            <ProposalConfirmCard
              proposal={message.proposal}
              editedParams={editedParamsByExecution[message.proposal.executionId] ?? {}}
              isEditing={Boolean(editingProposalIds[message.proposal.executionId])}
              isBusy={busyExecutionId === message.proposal.executionId}
              isDarkTheme={isDarkTheme}
              locale={locale}
              copy={copy}
              onFieldChange={(key, val) =>
                onUpdateField(message.proposal?.executionId ?? '', key, val)
              }
              onAddOptionalField={(key, defaultVal, openEditor) =>
                onAddOptionalField(message.proposal?.executionId ?? '', key, defaultVal, openEditor)
              }
              onToggleEdit={() => onToggleEdit(message.proposal?.executionId ?? '')}
              onCancel={() => onCancelProposal(message.id)}
              onConfirm={() => {
                if (message.proposal) {
                  onConfirmProposal(message.id, message.proposal);
                }
              }}
            />
          ) : null}

          {message.formFill ? (
            <FormFillCard
              proposal={message.formFill}
              result={message.formFillResult}
              locale={locale}
              copy={copy}
              onApply={(fields) => onApplyFormFill(message.id, fields)}
            />
          ) : null}

          {message.approval ? (
            <div className="space-y-1.5 rounded-xl border border-border bg-muted/50 p-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <ShieldUserIcon aria-hidden="true" className="size-4 text-primary" />
                <span>{copy.approvalPendingTitle}</span>
              </div>
              <p className="text-muted-foreground">{message.approval.summaryText}</p>
            </div>
          ) : null}

          {!message.proposal && message.statusLabel ? (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              {message.statusTone === 'error' ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-destructive/35 bg-destructive/10 px-2.5 py-0.5 text-[11px] font-medium text-destructive">
                  <CloseCircleIcon aria-hidden="true" className="size-3.5" />
                  <span>{message.statusLabel}</span>
                </span>
              ) : (
                <Badge variant={message.statusTone === 'neutral' ? 'outline' : 'success'}>
                  {message.statusTone !== 'neutral' ? (
                    <CheckCircleIcon aria-hidden="true" className="size-3.5" />
                  ) : null}
                  <span>{message.statusLabel}</span>
                </Badge>
              )}
            </div>
          ) : null}
        </div>

        {/* Subtle interactive action bar below assistant reply: Copy, Retry, Thumbs Up/Down (matches Image 5) */}
        {!message.proposal ? (
          <div className="flex items-center gap-1 px-1 text-muted-foreground">
            <button
              type="button"
              aria-label={isCopied ? copy.copied : copy.copy}
              title={isCopied ? copy.copied : copy.copy}
              onClick={() => onCopy(message.id, message.text)}
              className="inline-flex size-6 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground"
            >
              {isCopied ? (
                <CheckIcon aria-hidden="true" className="size-3.5 text-success" />
              ) : (
                <CopyIcon aria-hidden="true" className="size-3.5" />
              )}
            </button>

            {onRetry ? (
              <button
                type="button"
                aria-label={copy.retryAction}
                title={copy.retryAction}
                disabled={streaming}
                onClick={onRetry}
                className="inline-flex size-6 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
              >
                <RestartIcon aria-hidden="true" className="size-3.5" />
              </button>
            ) : null}

            <button
              type="button"
              aria-label={copy.helpfulLabel}
              title={copy.helpfulLabel}
              aria-pressed={feedback === 'up'}
              onClick={() => setFeedback((prev) => (prev === 'up' ? null : 'up'))}
              className={cn(
                'inline-flex size-6 items-center justify-center rounded-md transition-colors hover:bg-muted',
                feedback === 'up' ? 'bg-success/15 text-success' : 'hover:text-foreground',
              )}
            >
              <ThumbIcon direction="up" />
            </button>

            <button
              type="button"
              aria-label={copy.notHelpfulLabel}
              title={copy.notHelpfulLabel}
              aria-pressed={feedback === 'down'}
              onClick={() => setFeedback((prev) => (prev === 'down' ? null : 'down'))}
              className={cn(
                'inline-flex size-6 items-center justify-center rounded-md transition-colors hover:bg-muted',
                feedback === 'down'
                  ? 'bg-destructive/15 text-destructive'
                  : 'hover:text-foreground',
              )}
            >
              <ThumbIcon direction="down" />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
