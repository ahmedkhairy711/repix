import type { CopilotActionProposalDto, CopilotLocalFetchEventPayload } from '@repix/contracts';
import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';
import type {
  ChatMessage,
  CopilotEmbedCopy,
  EmbedConfig,
  HostIdentityResult,
} from './copilot-embed-types';
import { formatCopilotUserError } from './copilot-error-format';
import { dateTimeLocalToIso, resolveSmartFieldMeta } from './copilot-field-format';
import { copilotEmbedApi } from './copilot-sse-client';

export function buildInitialEditableParams(
  proposal: CopilotActionProposalDto,
): Record<string, string> {
  const initial: Record<string, string> = {};
  for (const [k, v] of Object.entries(proposal.previewParams)) {
    initial[k] = typeof v === 'string' ? v : JSON.stringify(v);
  }
  return initial;
}

export function formatProposalIntro(
  proposal: CopilotActionProposalDto,
  locale: 'ar' | 'en',
): string {
  return locale === 'ar'
    ? `جهّزت لك «${proposal.displayNameAr}» — راجع التفاصيل واضغط تأكيد:`
    : `Prepared "${proposal.displayNameEn}" — review and confirm below:`;
}

function parseSubmittedProposalParams(
  proposal: CopilotActionProposalDto,
  rawEdits: Record<string, string>,
  locale: 'ar' | 'en',
): Record<string, unknown> {
  const parsed: Record<string, unknown> = {};
  for (const [k, rawVal] of Object.entries(rawEdits)) {
    const original = proposal.previewParams[k];
    const meta = resolveSmartFieldMeta(proposal.previewSchema, k, rawVal, locale);
    if (typeof original === 'number' || meta.inputKind === 'number') {
      const num = Number(rawVal);
      parsed[k] = Number.isNaN(num) ? rawVal : num;
    } else if (typeof original === 'boolean' || meta.inputKind === 'boolean') {
      parsed[k] = rawVal === 'true';
    } else if (meta.inputKind === 'datetime-local') {
      parsed[k] = dateTimeLocalToIso(rawVal);
    } else {
      parsed[k] = rawVal;
    }
  }
  return parsed;
}

interface UseCopilotProposalsOptions {
  config: EmbedConfig | null;
  locale: 'ar' | 'en';
  copy: CopilotEmbedCopy;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  requestHostIdentity: () => Promise<HostIdentityResult>;
  handleLocalFetchStep: (
    activeConfig: EmbedConfig,
    initialInstruction: CopilotLocalFetchEventPayload,
    identity: HostIdentityResult,
    targetMessageId?: string,
  ) => Promise<void>;
  notifyActionCompleted: (payload: {
    actionSlug: string;
    executionId: string;
    status: 'completed' | 'failed';
    resultData?: unknown;
  }) => void;
  refreshApprovals: (activeConfig: EmbedConfig) => Promise<void>;
  onError: (message: string | null) => void;
}

/**
 * Manages editable proposal parameters, inline edit toggles, optional field
 * quick-add, cancel, and deterministic Tier 1 confirmation execution.
 */
export function useCopilotProposals(opts: UseCopilotProposalsOptions) {
  const {
    config,
    locale,
    copy,
    setMessages,
    requestHostIdentity,
    handleLocalFetchStep,
    notifyActionCompleted,
    refreshApprovals,
    onError,
  } = opts;

  const [editedParamsByExecution, setEditedParamsByExecution] = useState<
    Record<string, Record<string, string>>
  >({});
  const [editingProposalIds, setEditingProposalIds] = useState<Record<string, boolean>>({});
  const [busyExecutionId, setBusyExecutionId] = useState<string | null>(null);

  const registerProposal = useCallback((proposal: CopilotActionProposalDto): void => {
    setEditedParamsByExecution((prev) => ({
      ...prev,
      [proposal.executionId]: buildInitialEditableParams(proposal),
    }));
  }, []);

  const clearEditingState = useCallback((): void => {
    setEditingProposalIds({});
  }, []);

  const resetProposals = useCallback((): void => {
    setEditedParamsByExecution({});
    setEditingProposalIds({});
  }, []);

  const updateProposalField = useCallback(
    (executionId: string, fieldKey: string, nextVal: string): void => {
      setEditedParamsByExecution((prev) => ({
        ...prev,
        [executionId]: { ...prev[executionId], [fieldKey]: nextVal },
      }));
    },
    [],
  );

  const toggleProposalEdit = useCallback((executionId: string): void => {
    setEditingProposalIds((prev) => ({ ...prev, [executionId]: !prev[executionId] }));
  }, []);

  const addOptionalProposalField = useCallback(
    (executionId: string, fieldKey: string, defaultValue: string, openEditor: boolean): void => {
      setEditedParamsByExecution((prev) => ({
        ...prev,
        [executionId]: { ...prev[executionId], [fieldKey]: defaultValue },
      }));
      if (openEditor) {
        setEditingProposalIds((prev) => ({ ...prev, [executionId]: true }));
      }
    },
    [],
  );

  const cancelProposal = useCallback(
    (messageId: string): void => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                proposal: undefined,
                statusLabel: copy.cancelledLabel,
                statusTone: 'neutral',
              }
            : m,
        ),
      );
    },
    [copy.cancelledLabel, setMessages],
  );

  const confirmProposal = useCallback(
    async (messageId: string, proposal: CopilotActionProposalDto): Promise<void> => {
      if (!config) {
        return;
      }
      setBusyExecutionId(proposal.executionId);
      onError(null);
      try {
        const identity = await requestHostIdentity();
        const parsedEdits = parseSubmittedProposalParams(
          proposal,
          editedParamsByExecution[proposal.executionId] ?? {},
          locale,
        );
        const resultEvent = await copilotEmbedApi.confirmExecution(
          config.apiBaseUrl,
          proposal.executionId,
          {
            publicKey: config.publicKey,
            confirmationToken: proposal.confirmationToken,
            editedParams: parsedEdits,
            identityToken: identity.token ?? undefined,
            browserActorContext: identity.browserActorContext,
          },
        );

        if (resultEvent.event === 'step.local_fetch') {
          setMessages((prev) =>
            prev.map((m) => (m.id === messageId ? { ...m, proposal: undefined } : m)),
          );
          await handleLocalFetchStep(config, resultEvent.data, identity, messageId);
          return;
        }
        if (resultEvent.event === 'run.approval_pending') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === messageId
                ? {
                    ...m,
                    proposal: undefined,
                    approval: resultEvent.data,
                    statusLabel: copy.approvalPendingTitle,
                    statusTone: 'neutral',
                    text: resultEvent.data.summaryText,
                  }
                : m,
            ),
          );
          void refreshApprovals(config);
          return;
        }
        if (resultEvent.event === 'run.error') {
          onError(formatCopilotUserError(resultEvent.data, locale));
          return;
        }
        if (resultEvent.event === 'run.completed') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === messageId
                ? {
                    ...m,
                    proposal: undefined,
                    statusLabel: copy.completedLabel,
                    statusTone: 'success',
                    actionSlug: proposal.actionSlug,
                    resultData: resultEvent.data.resultData,
                    text: resultEvent.data.message || m.text,
                  }
                : m,
            ),
          );
          notifyActionCompleted({
            actionSlug: proposal.actionSlug,
            executionId: proposal.executionId,
            status: 'completed',
            resultData: resultEvent.data.resultData,
          });
        }
      } catch (err: unknown) {
        onError(formatCopilotUserError(err, locale));
      } finally {
        setBusyExecutionId(null);
      }
    },
    [
      config,
      copy.approvalPendingTitle,
      copy.completedLabel,
      editedParamsByExecution,
      handleLocalFetchStep,
      locale,
      notifyActionCompleted,
      onError,
      refreshApprovals,
      requestHostIdentity,
      setMessages,
    ],
  );

  return {
    editedParamsByExecution,
    editingProposalIds,
    busyExecutionId,
    registerProposal,
    clearEditingState,
    resetProposals,
    updateProposalField,
    toggleProposalEdit,
    addOptionalProposalField,
    cancelProposal,
    confirmProposal,
  };
}
