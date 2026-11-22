import type { AssistantThreadSummaryDto } from '@repix/contracts';
import { useCallback, useEffect, useState } from 'react';
import { assistantApi } from './assistant-api';
import type { PortalChatMessage } from './use-assistant-portal';

/**
 * Manages persisted Workspace Knowledge Assistant threads (list, open, delete, optimistic upsert).
 */
export function useAssistantThreads(workspaceId: string | null) {
  const [threads, setThreads] = useState<AssistantThreadSummaryDto[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(false);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);

  useEffect(() => {
    if (!workspaceId) {
      return undefined;
    }
    const wsId = workspaceId;
    const controller = new AbortController();
    async function loadThreads(): Promise<void> {
      setThreadsLoading(true);
      try {
        const list = await assistantApi.listThreads(wsId, controller.signal);
        if (!controller.signal.aborted) {
          setThreads(list);
        }
      } catch {
        // Non-blocking: chat remains usable even if thread list fails to load
      } finally {
        if (!controller.signal.aborted) {
          setThreadsLoading(false);
        }
      }
    }
    void loadThreads();
    return () => controller.abort();
  }, [workspaceId]);

  const upsertThreadSummary = useCallback((threadId: string, title: string): void => {
    const now = new Date().toISOString();
    setActiveThreadId(threadId);
    setThreads((prev) => {
      const existing = prev.find((t) => t.id === threadId);
      const updated: AssistantThreadSummaryDto = existing
        ? { ...existing, updatedAt: now }
        : { id: threadId, title, createdAt: now, updatedAt: now };
      return [updated, ...prev.filter((t) => t.id !== threadId)];
    });
  }, []);

  const loadThreadMessages = useCallback(
    async (threadId: string): Promise<PortalChatMessage[] | null> => {
      if (!workspaceId) {
        return null;
      }
      const detail = await assistantApi.getThread(workspaceId, threadId);
      setActiveThreadId(detail.thread.id);
      return detail.messages.map((msg): PortalChatMessage => {
        const entry: PortalChatMessage = {
          id: msg.id,
          role: msg.role,
          text: msg.content,
          citations: msg.citations,
          actions: msg.actions,
        };
        if (msg.grounded !== null) {
          entry.grounded = msg.grounded;
        }
        return entry;
      });
    },
    [workspaceId],
  );

  const removeThread = useCallback(
    async (threadId: string): Promise<boolean> => {
      if (!workspaceId) {
        return false;
      }
      await assistantApi.deleteThread(workspaceId, threadId);
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
      const wasActive = activeThreadId === threadId;
      if (wasActive) {
        setActiveThreadId(null);
      }
      return wasActive;
    },
    [activeThreadId, workspaceId],
  );

  return {
    threads,
    threadsLoading,
    activeThreadId,
    setActiveThreadId,
    upsertThreadSummary,
    loadThreadMessages,
    removeThread,
  };
}
