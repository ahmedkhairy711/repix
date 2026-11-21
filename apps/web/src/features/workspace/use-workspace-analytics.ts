import type { WorkspaceOverviewAnalyticsDto } from '@repix/contracts';
import { useCallback, useEffect, useState } from 'react';
import { businessApi } from '@/features/business/business-api';

export interface WorkspaceAnalyticsState {
  data: WorkspaceOverviewAnalyticsDto | null;
  loading: boolean;
  failed: boolean;
  windowDays: 7 | 30;
  setWindowDays: (days: 7 | 30) => void;
  reload: () => void;
}

export function useWorkspaceAnalytics(workspaceId: string): WorkspaceAnalyticsState {
  const [windowDays, setWindowDaysState] = useState<7 | 30>(7);
  const [data, setData] = useState<WorkspaceOverviewAnalyticsDto | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const loaded = await businessApi.getOverviewAnalytics(
          workspaceId,
          windowDays,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setData(loaded);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setFailed(true);
        }
      }
    }
    void load();
    return () => {
      controller.abort();
    };
  }, [windowDays, workspaceId]);

  const setWindowDays = useCallback((days: 7 | 30): void => {
    setFailed(false);
    setWindowDaysState(days);
  }, []);

  const reload = useCallback((): void => {
    setFailed(false);
    async function run(): Promise<void> {
      try {
        const loaded = await businessApi.getOverviewAnalytics(workspaceId, windowDays);
        setData(loaded);
      } catch {
        setFailed(true);
      }
    }
    void run();
  }, [windowDays, workspaceId]);

  return {
    data,
    loading: data === null && !failed,
    failed,
    windowDays,
    setWindowDays,
    reload,
  };
}
