import type { OnboardingStatusDto } from '@repix/contracts';
import { useEffect, useState } from 'react';
import { businessApi } from './business-api';

export interface OnboardingStatusState {
  status: OnboardingStatusDto | null;
  failed: boolean;
}

/** Retry by remounting the caller with a new key, as the team page does. */
export function useOnboardingStatus(workspaceId: string): OnboardingStatusState {
  const [status, setStatus] = useState<OnboardingStatusDto | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const loaded = await businessApi.getOnboardingStatus(workspaceId, controller.signal);
        if (!controller.signal.aborted) {
          setStatus(loaded);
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
  }, [workspaceId]);

  return { status, failed };
}
