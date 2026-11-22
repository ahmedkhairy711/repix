import type { ApprovalRequestDto } from '@repix/contracts';
import { useCallback, useEffect, useState } from 'react';
import type { EmbedConfig, HostIdentityResult } from './copilot-embed-types';
import { formatCopilotUserError } from './copilot-error-format';
import { copilotEmbedApi } from './copilot-sse-client';

interface UseCopilotApprovalsOptions {
  config: EmbedConfig | null;
  locale: 'ar' | 'en';
  requestHostIdentity: () => Promise<HostIdentityResult>;
  onError: (message: string | null) => void;
}

export interface CopilotApprovalsState {
  approvals: ApprovalRequestDto[];
  loadingApprovals: boolean;
  decidingApprovalId: string | null;
  reasonByApprovalId: Record<string, string>;
  setReason: (approvalId: string, value: string) => void;
  refreshApprovals: (activeConfig: EmbedConfig, signal?: AbortSignal) => Promise<void>;
  decideApproval: (approvalId: string, decision: 'approve' | 'reject') => Promise<void>;
}

/**
 * Manages the manager Approvals tab state, background 20s polling, and
 * approve/reject mutations for the embedded Copilot widget.
 */
export function useCopilotApprovals({
  config,
  locale,
  requestHostIdentity,
  onError,
}: UseCopilotApprovalsOptions): CopilotApprovalsState {
  const [approvals, setApprovals] = useState<ApprovalRequestDto[]>([]);
  const [loadingApprovals, setLoadingApprovals] = useState(false);
  const [decidingApprovalId, setDecidingApprovalId] = useState<string | null>(null);
  const [reasonByApprovalId, setReasonByApprovalId] = useState<Record<string, string>>({});

  const refreshApprovals = useCallback(
    async (activeConfig: EmbedConfig, signal?: AbortSignal): Promise<void> => {
      setLoadingApprovals(true);
      try {
        const identity = await requestHostIdentity();
        const pending = await copilotEmbedApi.listPendingApprovals(
          activeConfig.apiBaseUrl,
          {
            publicKey: activeConfig.publicKey,
            identityToken: identity.token ?? undefined,
            browserActorContext: identity.browserActorContext,
          },
          signal,
        );
        if (!signal?.aborted) {
          setApprovals(pending);
        }
      } catch {
        // Non-managers or offline hosts simply see empty approvals list
      } finally {
        if (!signal?.aborted) {
          setLoadingApprovals(false);
        }
      }
    },
    [requestHostIdentity],
  );

  useEffect(() => {
    if (!config) {
      return undefined;
    }
    const activeConfig = config;
    const controller = new AbortController();
    async function poll(): Promise<void> {
      try {
        const identity = await requestHostIdentity();
        const pending = await copilotEmbedApi.listPendingApprovals(
          activeConfig.apiBaseUrl,
          {
            publicKey: activeConfig.publicKey,
            identityToken: identity.token ?? undefined,
            browserActorContext: identity.browserActorContext,
          },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setApprovals(pending);
        }
      } catch {
        // Ignore background poll errors
      }
    }
    void poll();
    const interval = window.setInterval(() => {
      void poll();
    }, 20_000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [config, requestHostIdentity]);

  const setReason = useCallback((approvalId: string, value: string): void => {
    setReasonByApprovalId((prev) => ({ ...prev, [approvalId]: value }));
  }, []);

  const decideApproval = useCallback(
    async (approvalId: string, decision: 'approve' | 'reject'): Promise<void> => {
      if (!config) {
        return;
      }
      setDecidingApprovalId(approvalId);
      onError(null);
      try {
        const identity = await requestHostIdentity();
        await copilotEmbedApi.decideApproval(config.apiBaseUrl, approvalId, {
          publicKey: config.publicKey,
          decision,
          reason: reasonByApprovalId[approvalId]?.trim() || undefined,
          identityToken: identity.token ?? undefined,
          browserActorContext: identity.browserActorContext,
        });
        await refreshApprovals(config);
      } catch (err: unknown) {
        onError(formatCopilotUserError(err, locale));
      } finally {
        setDecidingApprovalId(null);
      }
    },
    [config, locale, onError, reasonByApprovalId, refreshApprovals, requestHostIdentity],
  );

  return {
    approvals,
    loadingApprovals,
    decidingApprovalId,
    reasonByApprovalId,
    setReason,
    refreshApprovals,
    decideApproval,
  };
}
