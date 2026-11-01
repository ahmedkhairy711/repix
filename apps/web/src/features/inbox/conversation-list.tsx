import { ConversationStatus } from '@repix/contracts';
import type { ConversationListDto, ConversationSummaryDto } from '@repix/contracts';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { ConversationFlowFigure } from '@/components/brand/conversation-flow-figure';
import { Alert } from '@/components/ui/alert';
import { UserAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { CountBadge } from '@/components/ui/count-badge';
import { MagnifierIcon, RestartIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { Spinner } from '@/components/ui/spinner';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { attachmentMeta } from './attachment-meta';
import { inboxApi } from './inbox-api';
import { avatarName, CHANNEL_LABEL_KEYS, contactName, formatListTime } from './inbox-format';
import { NotificationsToggle } from './notifications-toggle';

const POLL_MS = 5_000;
const SEARCH_DELAY_MS = 300;

const STATUS_TABS: { value: ConversationStatus; labelKey: MessageKey; emptyKey: MessageKey }[] = [
  { value: ConversationStatus.Open, labelKey: 'inboxStatusOpen', emptyKey: 'inboxEmptyOpenTitle' },
  {
    value: ConversationStatus.Pending,
    labelKey: 'inboxStatusPending',
    emptyKey: 'inboxEmptyPendingTitle',
  },
  {
    value: ConversationStatus.Closed,
    labelKey: 'inboxStatusClosed',
    emptyKey: 'inboxEmptyClosedTitle',
  },
];

interface ListState {
  /** The filter this data belongs to; a different filter means it is still loading. */
  key: string;
  items: ConversationSummaryDto[];
  nextCursor: string | null;
  extended: boolean;
  error: boolean;
}

function mergeFirstPage(
  fresh: ConversationListDto,
  previous: ListState | null,
  key: string,
): ListState {
  if (!previous || previous.key !== key || !previous.extended) {
    return { key, items: fresh.items, nextCursor: fresh.nextCursor, extended: false, error: false };
  }
  const freshIds = new Set(fresh.items.map((item) => item.id));
  return {
    ...previous,
    items: [...fresh.items, ...previous.items.filter((item) => !freshIds.has(item.id))],
    error: false,
  };
}

function ConversationRow({
  conversation,
  selected,
  onSelect,
}: {
  conversation: ConversationSummaryDto;
  selected: boolean;
  onSelect: () => void;
}): ReactElement {
  const { locale, t } = useLocale();
  const name = contactName(conversation);
  const last = conversation.lastMessage;
  const unread = conversation.unreadCount > 0;
  const attachment = last?.type === 'attachment' ? attachmentMeta(last.attachmentKind) : null;
  const AttachmentIcon = attachment?.icon;
  // Like WhatsApp: the caption when there is one, otherwise what was sent ("Photo").
  const preview =
    last?.text ?? (attachment ? t(attachment.labelKey) : last ? t('messageUnsupported') : '');

  return (
    <li>
      <button
        type="button"
        aria-current={selected ? 'true' : undefined}
        onClick={onSelect}
        className={cn(
          'repix-press flex w-full items-start gap-3 rounded-sm px-3 py-3 text-start transition-colors duration-(--duration-base)',
          selected ? 'bg-accent text-accent-foreground' : 'hover:bg-muted',
        )}
      >
        <UserAvatar fullName={avatarName(conversation)} size="md" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span
              dir={conversation.contact.displayName ? 'auto' : 'ltr'}
              className={cn(
                'truncate text-sm text-foreground',
                unread ? 'font-bold' : 'font-semibold',
              )}
            >
              {name}
            </span>
            {conversation.lastMessageAt ? (
              <span
                className={cn(
                  'shrink-0 text-xs tabular-nums',
                  unread ? 'font-semibold text-primary' : 'text-muted-foreground',
                )}
              >
                {formatListTime(conversation.lastMessageAt, locale)}
              </span>
            ) : null}
          </span>
          <span
            className={cn(
              'mt-0.5 flex items-center gap-1.5 text-sm',
              unread ? 'font-medium text-foreground' : 'text-muted-foreground',
            )}
          >
            {last?.direction === 'outbound' ? (
              <span className="sr-only">{t('deliverySent')}: </span>
            ) : null}
            {AttachmentIcon ? (
              <AttachmentIcon aria-hidden="true" className="size-4 shrink-0" />
            ) : null}
            {/* The wrapper keeps the line at the row's start edge; the text keeps its own direction. */}
            <span className="flex min-w-0 flex-1">
              <span dir="auto" className="truncate">
                {preview}
              </span>
            </span>
            {unread ? (
              <CountBadge count={conversation.unreadCount} label={t('unreadMessagesLabel')} />
            ) : null}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {t(CHANNEL_LABEL_KEYS[conversation.channel.provider])}
          </span>
        </span>
      </button>
    </li>
  );
}

export function ConversationList({
  workspaceId,
  selectedId,
  refreshKey,
  onSelect,
}: {
  workspaceId: string;
  selectedId: string | null;
  refreshKey: number;
  onSelect: (conversationId: string) => void;
}): ReactElement {
  const { t } = useLocale();
  const [status, setStatus] = useState<ConversationStatus>(ConversationStatus.Open);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [state, setState] = useState<ListState | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadSeed, setReloadSeed] = useState(0);
  const refreshRef = useRef<(() => void) | null>(null);

  const key = `${workspaceId}|${status}|${search}|${String(reloadSeed)}`;

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query.trim());
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load(): Promise<void> {
      try {
        const page = await inboxApi.list(
          workspaceId,
          { status, q: search || undefined },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setState((previous) => mergeFirstPage(page, previous, key));
        }
      } catch {
        if (!controller.signal.aborted) {
          setState((previous) =>
            previous?.key === key
              ? previous
              : { key, items: [], nextCursor: null, extended: false, error: true },
          );
        }
      }
      if (!controller.signal.aborted) {
        timer = setTimeout(() => {
          void load();
        }, POLL_MS);
      }
    }
    refreshRef.current = () => {
      clearTimeout(timer);
      void load();
    };
    void load();

    return () => {
      controller.abort();
      clearTimeout(timer);
      refreshRef.current = null;
    };
  }, [workspaceId, status, search, key]);

  // The parent bumps `refreshKey` after a reply or status change.
  useEffect(() => {
    if (refreshKey > 0) {
      refreshRef.current?.();
    }
  }, [refreshKey]);

  async function loadMore(): Promise<void> {
    if (!state?.nextCursor) {
      return;
    }
    setLoadingMore(true);
    try {
      const page = await inboxApi.list(workspaceId, {
        status,
        q: search || undefined,
        cursor: state.nextCursor,
      });
      setState((previous) =>
        previous?.key === key
          ? {
              ...previous,
              items: [...previous.items, ...page.items],
              nextCursor: page.nextCursor,
              extended: true,
            }
          : previous,
      );
    } finally {
      setLoadingMore(false);
    }
  }

  const ready = state?.key === key ? state : null;
  const emptyKey = search
    ? 'inboxEmptySearchTitle'
    : (STATUS_TABS.find((tab) => tab.value === status)?.emptyKey ?? 'inboxEmptyOpenTitle');

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 border-b border-border/70 p-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h1 className="text-lg font-semibold text-foreground">{t('inboxTitle')}</h1>
          <NotificationsToggle />
        </div>
        <div className="relative">
          <MagnifierIcon
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label={t('inboxSearchLabel')}
            placeholder={t('inboxSearchPlaceholder')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-10 ps-9"
          />
        </div>
        <SegmentedTabs
          label={t('inboxStatusFilterLabel')}
          value={status}
          options={STATUS_TABS.map((tab) => ({ value: tab.value, label: t(tab.labelKey) }))}
          onChange={setStatus}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {!ready ? (
          <ul aria-hidden="true" className="space-y-1">
            {[0, 1, 2, 3].map((row) => (
              <li key={row} className="flex items-start gap-3 px-3 py-3">
                <span className="repix-skeleton size-9 shrink-0 rounded-pill" />
                <span className="flex-1 space-y-2 pt-1">
                  <span className="repix-skeleton block h-3 w-2/5" />
                  <span className="repix-skeleton block h-3 w-4/5" />
                </span>
              </li>
            ))}
          </ul>
        ) : ready.error ? (
          <div className="space-y-3 p-2">
            <Alert variant="error">{t('inboxLoadError')}</Alert>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReloadSeed((seed) => seed + 1)}
            >
              <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
              <span>{t('retryAction')}</span>
            </Button>
          </div>
        ) : ready.items.length === 0 ? (
          <div className="px-3 py-8 text-center">
            {!search && status === ConversationStatus.Open ? (
              <ConversationFlowFigure
                label={t('heroFigureLabel')}
                className="repix-flow-surface mx-auto mb-2 w-44"
              />
            ) : null}
            <p className="text-sm font-semibold text-foreground">{t(emptyKey)}</p>
            {!search && status === ConversationStatus.Open ? (
              <p className="mx-auto mt-1 max-w-64 text-sm text-muted-foreground">
                {t('inboxEmptyOpenDesc')}
              </p>
            ) : null}
          </div>
        ) : (
          <>
            <ul className="space-y-0.5">
              {ready.items.map((conversation) => (
                <ConversationRow
                  key={conversation.id}
                  conversation={conversation}
                  selected={conversation.id === selectedId}
                  onSelect={() => {
                    haptic('selection');
                    onSelect(conversation.id);
                  }}
                />
              ))}
            </ul>
            {ready.nextCursor ? (
              <div className="p-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  disabled={loadingMore}
                  onClick={() => {
                    void loadMore();
                  }}
                >
                  {loadingMore ? <Spinner /> : null}
                  <span>{t('inboxLoadMore')}</span>
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
