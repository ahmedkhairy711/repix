import type {
  CopilotFormFillItemDto,
  CopilotLocalFetchEventPayload,
  CopilotPageContextDto,
  CopilotPageSnapshotDto,
  CopilotSseEvent,
} from '@repix/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  appendDeltaToMessage,
  clearStoredChat,
  dismissPendingMessages,
  patchMessageById,
  readQueryConfig,
  readStoredChat,
  writeStoredChat,
  type ChatMessage,
  type CopilotEmbedCopy,
  type EmbedConfig,
  type HostFormFillResult,
  type HostIdentityResult,
  type HostLocalFetchResult,
} from './copilot-embed-types';
import { formatCopilotUserError } from './copilot-error-format';
import { runLocalFetchStepLoop } from './copilot-local-fetch-handler';
import { streamCopilotRun } from './copilot-sse-client';
import { formatProposalIntro, useCopilotProposals } from './use-copilot-proposals';

interface UseCopilotChatOptions {
  config: EmbedConfig | null;
  locale: 'ar' | 'en';
  copy: CopilotEmbedCopy;
  pageContext: CopilotPageContextDto | undefined;
  readPageEnabled: boolean;
  requestHostIdentity: () => Promise<HostIdentityResult>;
  requestHostLocalFetch: (
    instruction: CopilotLocalFetchEventPayload,
  ) => Promise<HostLocalFetchResult>;
  requestPageSnapshot: () => Promise<CopilotPageSnapshotDto | null>;
  requestFormFill: (fields: CopilotFormFillItemDto[]) => Promise<HostFormFillResult>;
  notifyActionCompleted: (payload: {
    actionSlug: string;
    executionId: string;
    status: 'completed' | 'failed';
    resultData?: unknown;
  }) => void;
  refreshApprovals: (activeConfig: EmbedConfig) => Promise<void>;
  onError: (message: string | null) => void;
}

export function useCopilotChat(opts: UseCopilotChatOptions) {
  const {
    config,
    locale,
    copy,
    pageContext,
    readPageEnabled,
    requestHostIdentity,
    requestHostLocalFetch,
    requestPageSnapshot,
    requestFormFill,
    notifyActionCompleted,
    refreshApprovals,
    onError,
  } = opts;

  const [sessionId, setSessionId] = useState<string | undefined>(
    () => readStoredChat(readQueryConfig()?.publicKey).sessionId,
  );
  const [messages, setMessages] = useState<ChatMessage[]>(
    () => readStoredChat(readQueryConfig()?.publicKey).messages,
  );
  const [streaming, setStreaming] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const msgCounterRef = useRef(0);
  const nextId = useCallback((): string => {
    msgCounterRef.current += 1;
    return `msg-${String(Date.now())}-${String(msgCounterRef.current)}`;
  }, []);

  const registerProposalRef = useRef<(proposal: NonNullable<ChatMessage['proposal']>) => void>(
    () => undefined,
  );

  const handleLocalFetchStep = useCallback(
    async (
      activeConfig: EmbedConfig,
      initialInstruction: CopilotLocalFetchEventPayload,
      identity: HostIdentityResult,
      targetMessageId?: string,
    ): Promise<void> => {
      await runLocalFetchStepLoop({
        activeConfig,
        initialInstruction,
        identity,
        targetMessageId,
        locale,
        copy,
        nextId,
        setMessages,
        setStatusBanner,
        registerProposal: (proposal) => registerProposalRef.current(proposal),
        requestHostLocalFetch,
        notifyActionCompleted,
        refreshApprovals,
        onError,
      });
    },
    [copy, locale, nextId, notifyActionCompleted, onError, refreshApprovals, requestHostLocalFetch],
  );

  const proposals = useCopilotProposals({
    config,
    locale,
    copy,
    setMessages,
    requestHostIdentity,
    handleLocalFetchStep,
    notifyActionCompleted,
    refreshApprovals,
    onError,
  });

  useEffect(() => {
    registerProposalRef.current = proposals.registerProposal;
  }, [proposals.registerProposal]);

  const restoreForPublicKey = useCallback((publicKey: string): void => {
    const restored = readStoredChat(publicKey);
    if (restored.sessionId) {
      setSessionId(restored.sessionId);
    }
    if (restored.messages.length > 0) {
      setMessages(restored.messages);
    }
  }, []);

  useEffect(() => {
    if (!config) {
      return;
    }
    writeStoredChat(config.publicKey, sessionId, messages, copy.expiredLabel);
  }, [config, copy.expiredLabel, messages, sessionId]);

  const handleNewChat = useCallback((): void => {
    setMessages([]);
    setSessionId(undefined);
    onError(null);
    setStatusBanner(null);
    proposals.resetProposals();
    if (config) {
      clearStoredChat(config.publicKey);
    }
  }, [config, onError, proposals]);

  const submitPrompt = useCallback(
    async (rawText: string): Promise<void> => {
      if (!config || streaming) {
        return;
      }
      const trimmed = rawText.trim();
      if (!trimmed) {
        return;
      }

      onError(null);
      setStreaming(true);
      proposals.clearEditingState();
      setMessages((prev) => [
        ...dismissPendingMessages(prev, copy.skippedLabel),
        { id: nextId(), role: 'user', text: trimmed },
      ]);

      try {
        const [identity, liveSnapshot] = await Promise.all([
          requestHostIdentity(),
          readPageEnabled ? requestPageSnapshot() : Promise.resolve(null),
        ]);
        const effectivePageContext: CopilotPageContextDto | undefined = liveSnapshot
          ? { ...pageContext, pageSnapshot: liveSnapshot }
          : pageContext;
        const activeConfig = config;
        const pendingLocalFetches: CopilotLocalFetchEventPayload[] = [];
        let streamedMessageId: string | null = null;

        await streamCopilotRun(
          activeConfig.apiBaseUrl,
          {
            publicKey: activeConfig.publicKey,
            prompt: trimmed,
            sessionId,
            locale,
            pageContext: effectivePageContext,
            identityToken: identity.token ?? undefined,
            browserActorContext: identity.browserActorContext,
          },
          (sseEvent: CopilotSseEvent) => {
            switch (sseEvent.event) {
              case 'run.started':
                setSessionId(sseEvent.data.sessionId);
                break;
              case 'step.lookup':
                setStatusBanner(
                  sseEvent.data.state === 'running'
                    ? `${copy.lookupRunning} (${sseEvent.data.displayName})`
                    : null,
                );
                break;
              case 'step.local_fetch':
                pendingLocalFetches.push(sseEvent.data);
                break;
              case 'run.clarification':
                setMessages((prev) => [
                  ...prev,
                  {
                    id: nextId(),
                    role: 'assistant',
                    text: sseEvent.data.message,
                    clarificationOptions: sseEvent.data.options,
                  },
                ]);
                break;
              case 'run.action_proposed':
                proposals.registerProposal(sseEvent.data);
                setMessages((prev) => [
                  ...prev,
                  {
                    id: nextId(),
                    role: 'assistant',
                    text: formatProposalIntro(sseEvent.data, locale),
                    proposal: sseEvent.data,
                  },
                ]);
                break;
              case 'run.form_fill_proposed':
                setMessages((prev) => [
                  ...prev,
                  {
                    id: nextId(),
                    role: 'assistant',
                    text: sseEvent.data.summary,
                    formFill: sseEvent.data,
                  },
                ]);
                break;
              case 'run.approval_pending':
                setMessages((prev) => [
                  ...prev,
                  {
                    id: nextId(),
                    role: 'assistant',
                    text: sseEvent.data.summaryText,
                    approval: sseEvent.data,
                  },
                ]);
                void refreshApprovals(activeConfig);
                break;
              case 'run.message_delta':
                if (streamedMessageId === null) {
                  const newId = nextId();
                  streamedMessageId = newId;
                  setMessages((prev) => [
                    ...prev,
                    { id: newId, role: 'assistant', text: sseEvent.data.delta },
                  ]);
                } else {
                  const targetId = streamedMessageId;
                  const delta = sseEvent.data.delta;
                  setMessages((prev) => appendDeltaToMessage(prev, targetId, delta));
                }
                break;
              case 'run.completed': {
                setStatusBanner(null);
                if (sseEvent.data.message) {
                  const hasExecutedAction = Boolean(sseEvent.data.actionSlug);
                  const completedFields = {
                    text: sseEvent.data.message,
                    statusLabel: hasExecutedAction ? copy.completedLabel : undefined,
                    statusTone: 'success' as const,
                    actionSlug: sseEvent.data.actionSlug,
                    resultData: hasExecutedAction ? sseEvent.data.resultData : undefined,
                  };
                  if (streamedMessageId !== null) {
                    const targetId = streamedMessageId;
                    setMessages((prev) => patchMessageById(prev, targetId, completedFields));
                  } else {
                    setMessages((prev) => [
                      ...prev,
                      { id: nextId(), role: 'assistant', ...completedFields },
                    ]);
                  }
                }
                streamedMessageId = null;
                if (sseEvent.data.actionSlug) {
                  notifyActionCompleted({
                    actionSlug: sseEvent.data.actionSlug,
                    executionId: sseEvent.data.runId,
                    status: 'completed',
                    resultData: sseEvent.data.resultData,
                  });
                }
                break;
              }
              case 'run.error':
                setStatusBanner(null);
                onError(formatCopilotUserError(sseEvent.data, locale));
                break;
            }
          },
        );

        for (const instruction of pendingLocalFetches) {
          // oxlint-disable-next-line no-await-in-loop
          await handleLocalFetchStep(activeConfig, instruction, identity);
        }
      } catch (err: unknown) {
        onError(formatCopilotUserError(err, locale));
      } finally {
        setStatusBanner(null);
        setStreaming(false);
      }
    },
    [
      config,
      copy.completedLabel,
      copy.lookupRunning,
      copy.skippedLabel,
      handleLocalFetchStep,
      locale,
      nextId,
      notifyActionCompleted,
      onError,
      pageContext,
      proposals,
      readPageEnabled,
      refreshApprovals,
      requestHostIdentity,
      requestPageSnapshot,
      sessionId,
      streaming,
    ],
  );

  const applyFormFill = useCallback(
    async (messageId: string, fields: CopilotFormFillItemDto[]): Promise<void> => {
      const res = await requestFormFill(fields);
      setMessages((prev) => patchMessageById(prev, messageId, { formFillResult: res }));
    },
    [requestFormFill],
  );

  return {
    messages,
    streaming,
    statusBanner,
    editedParamsByExecution: proposals.editedParamsByExecution,
    editingProposalIds: proposals.editingProposalIds,
    busyExecutionId: proposals.busyExecutionId,
    restoreForPublicKey,
    handleNewChat,
    submitPrompt,
    applyFormFill,
    confirmProposal: proposals.confirmProposal,
    cancelProposal: proposals.cancelProposal,
    updateProposalField: proposals.updateProposalField,
    toggleProposalEdit: proposals.toggleProposalEdit,
    addOptionalProposalField: proposals.addOptionalProposalField,
  };
}
