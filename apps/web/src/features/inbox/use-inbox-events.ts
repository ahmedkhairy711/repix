import type { InboxRealtimeEvent } from '@repix/contracts';
import { useEffect, useRef } from 'react';
import { resolveApiUrl } from '@/lib/api-client';
import { announceInboxRead } from './use-unread-conversations';

function isInboxEvent(value: unknown): value is InboxRealtimeEvent {
  if (typeof value !== 'object' || value === null || !('type' in value)) {
    return false;
  }
  const { type } = value;
  return (
    type === 'message.created' ||
    type === 'message.status_updated' ||
    type === 'conversation.updated' ||
    type === 'heartbeat'
  );
}

/**
 * Subscribes to tenant-isolated real-time SSE notifications (`026-inbox-realtime-sse`).
 * Gracefully no-ops in environments without `EventSource` (such as jsdom unit tests).
 */
export function useInboxEvents(
  workspaceId: string | null | undefined,
  onEvent: (event: InboxRealtimeEvent) => void,
): void {
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!workspaceId || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      return undefined;
    }

    const url = resolveApiUrl(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/conversations/events`,
    );
    const source = new EventSource(url, { withCredentials: true });

    const handleMessage = (raw: MessageEvent<string>): void => {
      try {
        const parsed: unknown = JSON.parse(raw.data);
        if (!isInboxEvent(parsed) || parsed.type === 'heartbeat') {
          return;
        }
        onEventRef.current(parsed);
        announceInboxRead();
      } catch {
        // Ignore malformed SSE frames
      }
    };

    source.addEventListener('message', handleMessage);
    return () => {
      source.removeEventListener('message', handleMessage);
      source.close();
    };
  }, [workspaceId]);
}
