import type { CopilotActionProposalDto, CopilotFormFillItemDto } from '@repix/contracts';
import type { ReactElement } from 'react';
import { RepixMark } from '@/components/brand/repix-logo';
import { Badge } from '@/components/ui/badge';
import {
  CheckCircleIcon,
  CheckIcon,
  CloseCircleIcon,
  CopyIcon,
  ShieldUserIcon,
  StarsMinimalisticIcon,
} from '@/components/ui/icons';
import {
  extractResultFields,
  type ChatMessage,
  type CopilotEmbedCopy,
} from './copilot-embed-types';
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
  onUpdateField,
  onAddOptionalField,
  onToggleEdit,
  onCancelProposal,
  onConfirmProposal,
  onApplyFormFill,
}: ChatMessageBubbleProps): ReactElement {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[82%] rounded-md rounded-ee-2xs bg-primary px-3.5 py-2.5 text-[13.5px] font-medium leading-relaxed text-primary-foreground shadow-2xs">
          <p className="whitespace-pre-wrap break-words">{message.text}</p>
        </div>
      </div>
    );
  }

  const resultFields = extractResultFields(message.resultData, locale);

  return (
    <div className="group flex items-start gap-2.5">
      <div
        aria-hidden="true"
        className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-sm border border-primary/25 bg-primary/10 shadow-2xs"
      >
        <RepixMark className="h-3.5" decorative />
      </div>

      <div
        className={`min-w-0 flex-1 space-y-2.5 rounded-md rounded-ss-2xs border px-3.5 py-3 shadow-2xs transition-colors ${
          message.statusTone === 'error'
            ? 'border-destructive/40 bg-destructive/[0.05]'
            : 'border-border bg-card'
        }`}
      >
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

        {resultFields.length > 0 ? (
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

        {!message.proposal ? (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div>
              {message.statusLabel ? (
                message.statusTone === 'error' ? (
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
                )
              ) : null}
            </div>

            {!message.statusLabel ? (
              <button
                type="button"
                aria-label={isCopied ? copy.copied : copy.copy}
                onClick={() => onCopy(message.id, message.text)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground opacity-75 transition-opacity hover:bg-muted hover:text-foreground hover:opacity-100"
              >
                {isCopied ? (
                  <>
                    <CheckIcon aria-hidden="true" className="size-3 text-success" />
                    <span>{copy.copied}</span>
                  </>
                ) : (
                  <>
                    <CopyIcon aria-hidden="true" className="size-3" />
                    <span>{copy.copy}</span>
                  </>
                )}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
