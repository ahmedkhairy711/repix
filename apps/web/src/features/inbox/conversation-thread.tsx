import { ConversationStatus, MESSAGE_TEXT_MAX_LENGTH } from '@repix/contracts';
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useRef,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
} from 'react';
import { Alert } from '@/components/ui/alert';
import { UserAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  AltArrowLeftIcon,
  PlaneIcon,
  RestartIcon,
  StarsMinimalisticIcon,
  UserHandUpIcon,
} from '@/components/ui/icons';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { LeadPanel } from '@/features/leads/lead-panel';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import { inboxApi } from './inbox-api';
import {
  avatarName,
  CHANNEL_LABEL_KEYS,
  contactHandle,
  contactName,
  dayKey,
  formatDayLabel,
} from './inbox-format';
import { MessageBubble } from './message-bubble';
import { useConversationThread } from './use-conversation-thread';

const PINNED_THRESHOLD_PX = 480;

export function ConversationThread({
  workspaceId,
  conversationId,
  liveRefreshKey = 0,
  leadOpen,
  onLeadOpenChange,
  onBack,
  onChanged,
}: {
  workspaceId: string;
  conversationId: string;
  liveRefreshKey?: number;
  leadOpen: boolean;
  onLeadOpenChange: (open: boolean) => void;
  onBack: () => void;
  onChanged: () => void;
}): ReactElement {
  const { locale, t } = useLocale();
  const composerId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const fitComposer = useCallback((): void => {
    const element = composerRef.current;
    if (element) {
      element.style.height = 'auto';
      element.style.height = `${String(element.scrollHeight)}px`;
    }
  }, []);

  const handleAfterDraftApplied = useCallback(
    (focusComposer: boolean): void => {
      requestAnimationFrame(() => {
        fitComposer();
        if (focusComposer) {
          composerRef.current?.focus();
        }
      });
    },
    [fitComposer],
  );

  const thread = useConversationThread({
    workspaceId,
    conversationId,
    liveRefreshKey,
    onChanged,
    onAfterDraftApplied: handleAfterDraftApplied,
  });

  const messageCount = thread.detail?.messages.length ?? 0;

  useEffect(() => {
    const element = scrollRef.current;
    if (element && messageCount > 0) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messageCount]);

  function keepPinnedToBottom(): void {
    const element = scrollRef.current;
    if (
      element &&
      element.scrollHeight - element.scrollTop - element.clientHeight < PINNED_THRESHOLD_PX
    ) {
      element.scrollTop = element.scrollHeight;
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void thread.send();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void thread.send();
    }
  }

  if (!thread.detail) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        {thread.loadError ? (
          <>
            <Alert variant="error">{t('inboxThreadLoadError')}</Alert>
            <Button type="button" variant="outline" size="sm" onClick={thread.reload}>
              <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
              <span>{t('retryAction')}</span>
            </Button>
          </>
        ) : (
          <Spinner />
        )}
      </div>
    );
  }

  const { conversation, messages } = thread.detail;
  const name = contactName(conversation);
  const handle = contactHandle(conversation);

  return (
    <div className="flex h-full min-h-0">
      <div className={cn('flex min-w-0 flex-1 flex-col', leadOpen && 'hidden xl:flex')}>
        <header className="flex items-center gap-3 border-b border-border/70 p-3">
          <button
            type="button"
            aria-label={t('inboxBack')}
            onClick={onBack}
            className="repix-press inline-flex size-10 shrink-0 items-center justify-center rounded-sm text-foreground transition-colors duration-(--duration-base) hover:bg-muted md:hidden"
          >
            <AltArrowLeftIcon aria-hidden="true" className="size-5 rtl:-scale-x-100" />
          </button>
          <UserAvatar fullName={avatarName(conversation)} size="md" className="hidden sm:flex" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-start text-sm font-semibold text-foreground">
              <bdi dir={conversation.contact.displayName ? undefined : 'ltr'}>{name}</bdi>
            </h2>
            <p className="flex min-w-0 gap-1 text-xs text-muted-foreground">
              <span dir="ltr" className="truncate">
                {handle}
              </span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">
                {t(CHANNEL_LABEL_KEYS[conversation.channel.provider])}
              </span>
            </p>
          </div>
          <Button
            type="button"
            variant={leadOpen ? 'secondary' : 'outline'}
            size="sm"
            aria-pressed={leadOpen}
            aria-label={t('leadOpenButton')}
            onClick={() => {
              haptic('tap');
              onLeadOpenChange(!leadOpen);
            }}
            className="shrink-0 px-2.5 sm:px-3"
          >
            <UserHandUpIcon aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">{t('leadOpenButton')}</span>
          </Button>
          <Listbox
            size="sm"
            align="end"
            title={t('inboxStatusFilterLabel')}
            value={conversation.status}
            disabled={thread.updatingStatus}
            className="w-28 shrink-0 sm:w-32"
            options={[
              { value: ConversationStatus.Open, label: t('inboxStatusOpen') },
              { value: ConversationStatus.Pending, label: t('inboxStatusPending') },
              { value: ConversationStatus.Closed, label: t('inboxStatusClosed') },
            ]}
            onChange={(status) => {
              void thread.changeStatus(status);
            }}
          />
        </header>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5">
          <ol className="space-y-3">
            {messages.map((message, index) => {
              const previous = messages[index - 1];
              const newDay =
                !previous || dayKey(previous.occurredAt) !== dayKey(message.occurredAt);
              return (
                <Fragment key={message.id}>
                  {newDay ? (
                    <li className="py-2 text-center text-xs font-medium text-muted-foreground">
                      {formatDayLabel(message.occurredAt, locale)}
                    </li>
                  ) : null}
                  <MessageBubble
                    message={message}
                    attachmentUrl={(attachmentIndex) =>
                      inboxApi.attachmentUrl(
                        workspaceId,
                        conversationId,
                        message.id,
                        attachmentIndex,
                      )
                    }
                    onMediaLoad={keepPinnedToBottom}
                    retrying={thread.retryingId === message.id}
                    onRetry={() => {
                      void thread.retry(message.id);
                    }}
                  />
                </Fragment>
              );
            })}
          </ol>
        </div>

        <div className="space-y-2 border-t border-border/70 p-3">
          {conversation.aiPaused ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <span>{t('inboxAiPausedBanner')}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={thread.updatingAiState}
                onClick={() => void thread.toggleAiPaused(false)}
              >
                {thread.updatingAiState ? <Spinner /> : null}
                <span>{t('inboxAiResumeButton')}</span>
              </Button>
            </div>
          ) : null}
          {thread.notice ? (
            <Alert variant={thread.notice === 'inboxStatusConflict' ? 'info' : 'error'}>
              {t(thread.notice)}
            </Alert>
          ) : null}
          {thread.aiHandoffNotice ? (
            <Alert variant="info">{t(thread.aiHandoffNotice)}</Alert>
          ) : null}
          {thread.aiSources.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-primary/25 bg-primary/5 px-2.5 py-1.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <StarsMinimalisticIcon aria-hidden="true" className="size-3.5 text-primary" />
                <span className="font-medium text-foreground">{t('inboxAiGroundedSources')}:</span>
                {thread.aiSources.map((source) => (
                  <span
                    key={source.id}
                    className="rounded-sm bg-background px-1.5 py-0.5 text-[11px] text-muted-foreground ring-1 ring-border/70"
                  >
                    {source.title}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => thread.setAiSources([])}
                className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {t('inboxAiDismiss')}
              </button>
            </div>
          ) : null}
          {conversation.replyWindowOpen ? (
            <form onSubmit={handleSubmit} className="flex items-end gap-2">
              <label htmlFor={composerId} className="sr-only">
                {t('inboxComposerLabel')}
              </label>
              <Button
                type="button"
                variant="outline"
                disabled={thread.suggestingAi || thread.sending}
                aria-label={t('inboxAiSuggestButton')}
                title={t('inboxAiSuggestButton')}
                onClick={() => void thread.suggestAiDraft()}
                className="h-11 shrink-0 gap-1.5 px-3"
              >
                {thread.suggestingAi ? (
                  <Spinner />
                ) : (
                  <StarsMinimalisticIcon aria-hidden="true" className="size-4 text-primary" />
                )}
                <span className="hidden sm:inline">
                  {thread.suggestingAi ? t('inboxAiSuggesting') : t('inboxAiSuggestButton')}
                </span>
              </Button>
              <Textarea
                ref={composerRef}
                id={composerId}
                rows={1}
                value={thread.draft}
                maxLength={MESSAGE_TEXT_MAX_LENGTH}
                placeholder={t('inboxComposerPlaceholder')}
                aria-describedby={`${composerId}-hint`}
                dir={thread.draft ? 'auto' : undefined}
                onChange={(event) => {
                  thread.updateDraft(event.target.value);
                  fitComposer();
                }}
                onKeyDown={handleKeyDown}
                className="max-h-40 min-h-11 flex-1 resize-none overflow-y-auto leading-5"
              />
              <Button
                type="submit"
                aria-label={t('inboxSendButton')}
                disabled={thread.sending || thread.draft.trim().length === 0}
                className="size-11 shrink-0 px-0"
              >
                {thread.sending ? (
                  <Spinner />
                ) : (
                  <PlaneIcon aria-hidden="true" className="size-5 rtl:-scale-x-100" />
                )}
              </Button>
            </form>
          ) : (
            <Alert variant="info">{t('inboxReplyWindowClosed')}</Alert>
          )}
          {conversation.replyWindowOpen ? (
            <p
              id={`${composerId}-hint`}
              className="hidden px-1 text-xs text-muted-foreground sm:block"
            >
              {t('inboxComposerHint')}
            </p>
          ) : null}
        </div>
      </div>
      {leadOpen ? (
        <aside className="flex w-full min-w-0 flex-col border-border/70 xl:w-80 xl:shrink-0 xl:border-s">
          <LeadPanel
            key={conversationId}
            workspaceId={workspaceId}
            conversationId={conversationId}
            onClose={() => onLeadOpenChange(false)}
          />
        </aside>
      ) : null}
    </div>
  );
}
