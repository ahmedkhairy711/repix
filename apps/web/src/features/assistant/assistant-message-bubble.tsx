import type { CopilotActionProposalDto } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Link } from 'react-router';
import { RepixMark } from '@/components/brand/repix-logo';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  ArrowRightIcon,
  BoltIcon,
  CheckCircleIcon,
  CheckIcon,
  CopyIcon,
  NotebookBookmarkIcon,
  RestartIcon,
  VerifiedCheckIcon,
} from '@/components/ui/icons';
import { Spinner } from '@/components/ui/spinner';
import {
  formatHumanDisplayValue,
  localizeFieldLabel,
} from '@/features/copilot-embed/copilot-field-format';
import { CopilotMarkdown } from '@/features/copilot-embed/copilot-markdown';
import { SeedSampleButton } from '@/features/knowledge/seed-sample-button';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import type { PortalChatMessage } from './use-assistant-portal';

interface AssistantMessageBubbleProps {
  message: PortalChatMessage;
  canSend: boolean;
  canManage: boolean;
  workspaceId: string | null;
  confirmingId: string | null;
  onSendPrompt: (prompt: string) => void;
  onConfirmProposal: (proposal: CopilotActionProposalDto) => void;
  onSeedNotice: (notice: string) => void;
  onRetry?: () => void;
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

export function AssistantMessageBubble({
  message,
  canSend,
  canManage,
  workspaceId,
  confirmingId,
  onSendPrompt,
  onConfirmProposal,
  onSeedNotice,
  onRetry,
}: AssistantMessageBubbleProps): ReactElement {
  const { locale, t } = useLocale();
  const isAr = locale === 'ar';
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[84%] rounded-2xl rounded-ee-xs bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-2xs">
          <p className="whitespace-pre-wrap break-words">{message.text}</p>
        </div>
      </div>
    );
  }

  async function handleCopy(): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(message.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  }

  const isConfirmingProposal =
    Boolean(message.proposal) && confirmingId === message.proposal?.executionId;

  return (
    <div className="flex items-start gap-2.5">
      <div
        aria-hidden="true"
        className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 shadow-2xs"
      >
        <RepixMark className="h-3.5" decorative />
      </div>

      <div className="min-w-0 max-w-[88%] flex-1 space-y-1.5">
        <div className="space-y-2.5 rounded-2xl rounded-ss-xs border border-border/80 bg-card px-4 py-3 text-sm text-foreground shadow-2xs">
          <CopilotMarkdown content={message.text} locale={locale} />

          {message.instantSolver || (message.citations && message.citations.length > 0) ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2">
              {message.instantSolver ? (
                <span className="inline-flex items-center gap-1 rounded-pill border border-success/30 bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success">
                  <BoltIcon aria-hidden="true" className="size-3" />
                  <span>{t('assistantInstantSolverBadge')}</span>
                </span>
              ) : null}
              {message.citations && message.citations.length > 0 ? (
                <>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                    <NotebookBookmarkIcon aria-hidden="true" className="size-3" />
                    <span>{t('assistantKnowledgeCitationsLabel')}</span>
                  </span>
                  {message.citations.map((citation) => (
                    <Link
                      key={citation.id}
                      to={citation.type === 'profile' ? '/app/settings/business' : '/app/knowledge'}
                      className="inline-flex items-center rounded-pill border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                    >
                      {citation.title}
                    </Link>
                  ))}
                </>
              ) : null}
            </div>
          ) : null}

          {message.actions && message.actions.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
              {message.actions.map((action) => (
                <Link
                  key={`${action.to}:${action.label}`}
                  to={action.to}
                  className={buttonVariants({
                    variant: action.variant === 'primary' ? 'primary' : 'outline',
                    size: 'sm',
                  })}
                >
                  <span>{action.label}</span>
                  <ArrowRightIcon
                    aria-hidden="true"
                    className="size-3.5 shrink-0 rtl:-scale-x-100"
                  />
                </Link>
              ))}
              {message.grounded === false && canManage && workspaceId ? (
                <SeedSampleButton
                  workspaceId={workspaceId}
                  label={t('seedSampleAssistantButton')}
                  variant="outline"
                  onSeeded={(count, skipped) => {
                    onSeedNotice(
                      skipped
                        ? t('seedSampleAlreadyReady')
                        : t('seedSampleSuccess').replace('{count}', String(count)),
                    );
                  }}
                  onError={(err) => onSeedNotice(err)}
                />
              ) : null}
            </div>
          ) : null}

          {message.clarificationOptions && message.clarificationOptions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {message.clarificationOptions.map((opt) => (
                <button
                  key={`${opt.label}:${opt.prompt}`}
                  type="button"
                  disabled={!canSend}
                  onClick={() => onSendPrompt(opt.prompt)}
                  className="inline-flex items-center rounded-full border border-primary/35 bg-primary/10 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-primary/20 disabled:opacity-50"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : null}

          {message.proposal ? (
            <div className="space-y-3 rounded-2xl border border-border/90 bg-muted/25 p-3.5">
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-foreground">
                  {isAr ? 'هل أُنفّذ هذه التغييرات؟' : 'Should I apply these changes?'}
                </h4>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  {isAr
                    ? 'اطّلع مساعد Repix في هذه المحادثة على سياق مساحة العمل، لذلك يطلب تأكيدك قبل كل تغيير.'
                    : 'Repix AI reviewed workspace context in this chat, so it asks for your confirmation before every change.'}
                </p>
              </div>

              <div className="rounded-xl border border-border/75 bg-card p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[11px] font-bold text-foreground tabular-nums">
                    1
                  </span>
                  <span className="text-xs font-bold text-foreground">
                    {isAr
                      ? message.proposal.displayNameAr || message.proposal.displayNameEn
                      : message.proposal.displayNameEn || message.proposal.displayNameAr}
                  </span>
                </div>
                <dl className="space-y-1.5 border-s-2 border-border/75 ps-3 text-xs">
                  {Object.entries(message.proposal.previewParams).map(([key, val]) => (
                    <div key={key} className="flex items-center justify-between gap-3 py-0.5">
                      <dt className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        {isConfirmingProposal ? (
                          <CheckIcon aria-hidden="true" className="size-3 text-success" />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="size-3 rounded-full border-2 border-muted-foreground/40"
                          />
                        )}
                        <span>{localizeFieldLabel(key, null, locale)}</span>
                      </dt>
                      <dd className="truncate font-semibold text-foreground">
                        {formatHumanDisplayValue(val, locale)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <VerifiedCheckIcon aria-hidden="true" className="size-3.5" />
                  <span>{isAr ? 'لم يتغير شيء بعد' : 'Nothing changed yet'}</span>
                </span>
                <Button
                  type="button"
                  size="sm"
                  disabled={isConfirmingProposal}
                  onClick={() => {
                    if (message.proposal) {
                      onConfirmProposal(message.proposal);
                    }
                  }}
                  className="rounded-full bg-success px-4 text-xs font-bold text-white hover:bg-success/90"
                >
                  {isConfirmingProposal ? <Spinner /> : null}
                  <span>{t('assistantConfirmAction')}</span>
                </Button>
              </div>
            </div>
          ) : null}

          {message.statusBadge === 'completed' ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">
              <CheckCircleIcon aria-hidden="true" className="size-3.5" />
              <span>{t('assistantActionCompleted')}</span>
            </div>
          ) : null}
        </div>

        {/* Message action & feedback toolbar (Copy, Retry, Thumbs Up/Down) */}
        {!message.proposal ? (
          <div className="flex items-center gap-1 px-1 text-muted-foreground">
            <button
              type="button"
              aria-label={isAr ? (copied ? 'تم النسخ' : 'نسخ') : copied ? 'Copied' : 'Copy'}
              onClick={() => void handleCopy()}
              className="inline-flex size-6 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground"
            >
              {copied ? (
                <CheckIcon aria-hidden="true" className="size-3.5 text-success" />
              ) : (
                <CopyIcon aria-hidden="true" className="size-3.5" />
              )}
            </button>

            {onRetry ? (
              <button
                type="button"
                aria-label={isAr ? 'إعادة المحاولة' : 'Retry'}
                disabled={!canSend}
                onClick={onRetry}
                className="inline-flex size-6 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
              >
                <RestartIcon aria-hidden="true" className="size-3.5" />
              </button>
            ) : null}

            <button
              type="button"
              aria-label={isAr ? 'إجابة مفيدة' : 'Helpful response'}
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
              aria-label={isAr ? 'إجابة غير مفيدة' : 'Not helpful'}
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
