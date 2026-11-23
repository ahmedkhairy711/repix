import { useEffect, useRef, useState } from 'react';
import { formatCount } from '@/components/ui/count-badge';
import { inboxApi } from './inbox-api';

const POLL_MS = 10_000;

/** Dispatched after a conversation is marked read, so counts update at once. */
export const INBOX_READ_EVENT = 'repix:inbox-read';

export function announceInboxRead(): void {
  window.dispatchEvent(new Event(INBOX_READ_EVENT));
}

/** Conversations with messages the signed-in member has not seen. */
export function useUnreadConversations(workspaceId: string): number {
  const [state, setState] = useState<{ workspaceId: string; count: number } | null>(null);

  useEffect(() => {
    if (!workspaceId) {
      return undefined;
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load(): Promise<void> {
      try {
        const summary = await inboxApi.unread(workspaceId, controller.signal);
        if (!controller.signal.aborted) {
          setState({ workspaceId, count: summary.conversations });
        }
      } catch {
        // Keep the last count; the next poll tries again.
      }
      if (!controller.signal.aborted) {
        timer = setTimeout(() => {
          void load();
        }, POLL_MS);
      }
    }
    function refresh(): void {
      clearTimeout(timer);
      void load();
    }

    window.addEventListener(INBOX_READ_EVENT, refresh);
    document.addEventListener('visibilitychange', refresh);
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener(INBOX_READ_EVENT, refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [workspaceId]);

  return state?.workspaceId === workspaceId ? state.count : 0;
}

/**
 * Shows the count in the tab title, and raises a browser notification when it grows while the
 * tab is hidden. Notifications never include customer names or message text.
 */
export function useUnreadAttention(count: number, title: string, body: string): void {
  const previous = useRef<number | null>(null);

  useEffect(() => {
    document.title = count > 0 ? `(${formatCount(count)}) Repix` : 'Repix';
    const grew = previous.current !== null && count > previous.current;
    previous.current = count;
    if (
      grew &&
      document.hidden &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      const notification = new Notification(title, { body, tag: 'repix-inbox' });
      notification.addEventListener('click', () => {
        window.focus();
        window.location.assign('/app/inbox');
        notification.close();
      });
    }
  }, [count, title, body]);

  useEffect(
    () => () => {
      document.title = 'Repix';
    },
    [],
  );
}
