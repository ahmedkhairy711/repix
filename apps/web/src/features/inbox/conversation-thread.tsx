import { AuthErrorCode, ConversationStatus, MESSAGE_TEXT_MAX_LENGTH } from '@repix/contracts';
import type { ConversationDetailDto, MessageDto } from '@repix/contracts';
import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
} from 'react';
import { Alert } from '@/components/ui/alert';
import { UserAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { AltArrowLeftIcon, PlaneIcon, RestartIcon, UserHandUpIcon } from '@/components/ui/icons';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { LeadPanel } from '@/features/leads/lead-panel';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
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
import { announceInboxRead } from './use-unread-conversations';

const POLL_MS = 4_000;
/** How close to the bottom still counts as reading the latest messages. */
const PINNED_THRESHOLD_PX = 480;

function withMessage(detail: ConversationDetailDto, message: MessageDto): ConversationDetailDto {
  const others = detail.messages.filter((item) => item.id !== message.id);
  return { ...detail, messages: [...others, message] };
}

function sendErrorKey(error: unknown): MessageKey {
  if (error instanceof ApiClientError) {
    if (error.code === AuthErrorCode.ReplyWindowClosed) {
      return 'inboxReplyWindowClosed';
    }
    if (error.code === AuthErrorCode.ChannelUnavailable) {
      return 'inboxChannelUnavailable';
    }
  }
  return 'inboxSendError';
}

/** A request the server answered with a 4xx stored nothing, so its client ID can be reused. */
function wasRejected(error: unknown): boolean {
  return error instanceof ApiClientError && error.status >= 400 && error.status < 500;
}

export function ConversationThread({
  workspaceId,
  conversationId,
  leadOpen,
  onLeadOpenChange,
  onBack,
  onChanged,
}: {
  workspaceId: string;
  conversationId: string;
  leadOpen: boolean;
  onLeadOpenChange: (open: boolean) => void;
  onBack: () => void;
  onChanged: () => void;
}): ReactElement {
  const { locale, t } = useLocale();
  const composerId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const [detail, setDetail] = useState<ConversationDetailDto | null>(null);
  const [loadError, setLoadError] = useState(false);
  const reloadRef = useRef<(() => void) | null>(null);
  const [draft, setDraft] = useState('');
  const [clientMessageId, setClientMessageId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load(): Promise<void> {
      try {
        const loaded = await inboxApi.get(workspaceId, conversationId, controller.signal);
        if (!controller.signal.aborted) {
          setDetail(loaded);
          setLoadError(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoadError(true);
        }
      }
      if (!controller.signal.aborted) {
        timer = setTimeout(() => {
          void load();
        }, POLL_MS);
      }
    }
    reloadRef.current = () => {
      clearTimeout(timer);
      void load();
    };
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
      reloadRef.current = null;
    };
  }, [workspaceId, conversationId]);

  function keepPinnedToBottom(): void {
    const element = scrollRef.current;
    if (
      element &&
      element.scrollHeight - element.scrollTop - element.clientHeight < PINNED_THRESHOLD_PX
    ) {
      element.scrollTop = element.scrollHeight;
    }
  }

  /** One line tall at rest, level with the send button; grows with the text up to its cap. */
  function fitComposer(): void {
    const element = composerRef.current;
    if (element) {
      element.style.height = 'auto';
      element.style.height = `${String(element.scrollHeight)}px`;
    }
  }

  function reload(): void {
    reloadRef.current?.();
  }

  const messageCount = detail?.messages.length ?? 0;

  const unreadCount = detail?.conversation.unreadCount ?? 0;

  // Opening the conversation, or new customer messages arriving while it is visible, count as read.
  useEffect(() => {
    if (unreadCount === 0 || document.hidden) {
      return;
    }
    inboxApi
      .markRead(workspaceId, conversationId)
      .then(() => {
        setDetail((current) =>
          current
            ? { ...current, conversation: { ...current.conversation, unreadCount: 0 } }
            : current,
        );
        announceInboxRead();
        onChanged();
        return undefined;
      })
      .catch(() => {
        // The next poll still shows it unread and tries again.
      });
  }, [workspaceId, conversationId, unreadCount, onChanged]);

  useEffect(() => {
    const element = scrollRef.current;
    if (element && messageCount > 0) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messageCount]);

  async function send(): Promise<void> {
    const text = draft.trim();
    if (!text || sending) {
      return;
    }
    const id = clientMessageId ?? crypto.randomUUID();
    setClientMessageId(id);
    setSending(true);
    setNotice(null);
    try {
      const message = await inboxApi.send(workspaceId, conversationId, {
        text,
        clientMessageId: id,
      });
      haptic('success');
      setDetail((current) => (current ? withMessage(current, message) : current));
      setDraft('');
      setClientMessageId(null);
      requestAnimationFrame(fitComposer);
      onChanged();
    } catch (error: unknown) {
      haptic('error');
      setNotice(sendErrorKey(error));
      if (wasRejected(error)) {
        setClientMessageId(null);
        reload();
      }
    } finally {
      setSending(false);
    }
  }

  async function retry(messageId: string): Promise<void> {
    setRetryingId(messageId);
    try {
      const message = await inboxApi.retry(workspaceId, conversationId, messageId);
      setDetail((current) => (current ? withMessage(current, message) : current));
    } catch {
      haptic('error');
      setNotice('inboxSendError');
    } finally {
      setRetryingId(null);
    }
  }

  async function changeStatus(status: ConversationStatus): Promise<void> {
    if (!detail || status === detail.conversation.status) {
      return;
    }
    setUpdatingStatus(true);
    setNotice(null);
    try {
      const conversation = await inboxApi.updateStatus(workspaceId, conversationId, {
        status,
        expectedVersion: detail.conversation.version,
      });
      haptic('success');
      setDetail((current) => (current ? { ...current, conversation } : current));
      onChanged();
    } catch (error: unknown) {
      haptic('error');
      const conflict =
        error instanceof ApiClientError && error.code === AuthErrorCode.ConversationVersionConflict;
      setNotice(conflict ? 'inboxStatusConflict' : 'inboxStatusUpdateError');
      reload();
    } finally {
      setUpdatingStatus(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void send();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  }

  if (!detail) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        {loadError ? (
          <>
            <Alert variant="error">{t('inboxThreadLoadError')}</Alert>
            <Button type="button" variant="outline" size="sm" onClick={reload}>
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

  const { conversation, messages } = detail;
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
            disabled={updatingStatus}
            className="w-28 shrink-0 sm:w-32"
            options={[
              { value: ConversationStatus.Open, label: t('inboxStatusOpen') },
              { value: ConversationStatus.Pending, label: t('inboxStatusPending') },
              { value: ConversationStatus.Closed, label: t('inboxStatusClosed') },
            ]}
            onChange={(status) => {
              void changeStatus(status);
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
                    retrying={retryingId === message.id}
                    onRetry={() => {
                      void retry(message.id);
                    }}
                  />
                </Fragment>
              );
            })}
          </ol>
        </div>

        <div className="space-y-2 border-t border-border/70 p-3">
          {notice ? (
            <Alert variant={notice === 'inboxStatusConflict' ? 'info' : 'error'}>{t(notice)}</Alert>
          ) : null}
          {conversation.replyWindowOpen ? (
            <form onSubmit={handleSubmit} className="flex items-end gap-2">
              <label htmlFor={composerId} className="sr-only">
                {t('inboxComposerLabel')}
              </label>
              <Textarea
                ref={composerRef}
                id={composerId}
                rows={1}
                value={draft}
                maxLength={MESSAGE_TEXT_MAX_LENGTH}
                placeholder={t('inboxComposerPlaceholder')}
                aria-describedby={`${composerId}-hint`}
                // An empty `auto` box resolves to left-to-right, which pushes the placeholder left.
                dir={draft ? 'auto' : undefined}
                onChange={(event) => {
                  setDraft(event.target.value);
                  fitComposer();
                  setClientMessageId(null);
                }}
                onKeyDown={handleKeyDown}
                className="max-h-40 min-h-11 flex-1 resize-none overflow-y-auto leading-5"
              />
              <Button
                type="submit"
                aria-label={t('inboxSendButton')}
                disabled={sending || draft.trim().length === 0}
                className="size-11 shrink-0 px-0"
              >
                {sending ? (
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
