import type { InboxRealtimeEvent } from '@repix/contracts';
import { useCallback, useState, type ReactElement } from 'react';
import { useSearchParams } from 'react-router';
import { ConversationFlowFigure } from '@/components/brand/conversation-flow-figure';
import { useAuth } from '@/features/auth/auth-provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import { ConversationList } from './conversation-list';
import { ConversationThread } from './conversation-thread';
import { useInboxEvents } from './use-inbox-events';

/** The selection lives in `?c=`, so switching conversations keeps the page mounted. */
const SELECTED_PARAM = 'c';
const LEAD_PARAM = 'lead';

export function InboxPage(): ReactElement | null {
  const { session } = useAuth();
  const { t } = useLocale();
  const [searchParams, setSearchParams] = useSearchParams();
  const [refreshKey, setRefreshKey] = useState(0);
  const [threadRefreshKey, setThreadRefreshKey] = useState(0);
  const refreshList = useCallback(() => {
    setRefreshKey((key) => key + 1);
  }, []);
  const workspace = session?.activeWorkspace;
  const selectedId = searchParams.get(SELECTED_PARAM);
  const leadOpen = searchParams.get(LEAD_PARAM) === '1';

  const handleRealtimeEvent = useCallback(
    (event: InboxRealtimeEvent) => {
      setRefreshKey((key) => key + 1);
      if (
        selectedId &&
        (event.type === 'message.status_updated' ||
          ('conversationId' in event && event.conversationId === selectedId))
      ) {
        setThreadRefreshKey((key) => key + 1);
      }
    },
    [selectedId],
  );

  useInboxEvents(workspace?.id, handleRealtimeEvent);

  if (!workspace) {
    return null;
  }

  function select(conversationId: string | null): void {
    setSearchParams(conversationId ? { [SELECTED_PARAM]: conversationId } : {});
  }

  function setLeadOpen(open: boolean): void {
    if (selectedId) {
      setSearchParams(
        open
          ? { [SELECTED_PARAM]: selectedId, [LEAD_PARAM]: '1' }
          : { [SELECTED_PARAM]: selectedId },
      );
    }
  }

  return (
    <div className="flex h-[calc(100dvh-7.5rem)] min-h-[28rem] overflow-hidden rounded-lg border border-border/70 bg-card">
      <section
        aria-label={t('inboxTitle')}
        className={cn(
          'w-full min-w-0 flex-col border-border/70 md:flex md:w-80 md:shrink-0 md:border-e',
          selectedId ? 'hidden' : 'flex',
        )}
      >
        <ConversationList
          key={workspace.id}
          workspaceId={workspace.id}
          selectedId={selectedId}
          refreshKey={refreshKey}
          onSelect={select}
        />
      </section>

      <section className={cn('min-w-0 flex-1 flex-col', selectedId ? 'flex' : 'hidden md:flex')}>
        {selectedId ? (
          <ConversationThread
            key={`${workspace.id}:${selectedId}`}
            workspaceId={workspace.id}
            conversationId={selectedId}
            liveRefreshKey={threadRefreshKey}
            leadOpen={leadOpen}
            onLeadOpenChange={setLeadOpen}
            onBack={() => select(null)}
            onChanged={refreshList}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
            <ConversationFlowFigure
              label={t('heroFigureLabel')}
              className="repix-flow-surface w-56 max-w-full"
            />
            <p className="text-sm font-semibold text-foreground">{t('inboxSelectTitle')}</p>
            <p className="max-w-64 text-sm text-muted-foreground">{t('inboxSelectDesc')}</p>
          </div>
        )}
      </section>
    </div>
  );
}
