import {
  CopilotRunStatus,
  type CopilotActionProposalDto,
  type CopilotLocalFetchEventPayload,
} from '@repix/contracts';
import type { Dispatch, SetStateAction } from 'react';
import type {
  ChatMessage,
  CopilotEmbedCopy,
  EmbedConfig,
  HostIdentityResult,
  HostLocalFetchResult,
} from './copilot-embed-types';
import { formatCopilotUserError } from './copilot-error-format';
import { copilotEmbedApi } from './copilot-sse-client';
import { formatProposalIntro } from './use-copilot-proposals';

const MAX_LOCAL_FETCH_HOPS = 4;

export interface RunLocalFetchStepParams {
  activeConfig: EmbedConfig;
  initialInstruction: CopilotLocalFetchEventPayload;
  identity: HostIdentityResult;
  targetMessageId?: string;
  locale: 'ar' | 'en';
  copy: CopilotEmbedCopy;
  nextId: () => string;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  setStatusBanner: (banner: string | null) => void;
  registerProposal: (proposal: CopilotActionProposalDto) => void;
  requestHostLocalFetch: (
    instruction: CopilotLocalFetchEventPayload,
  ) => Promise<HostLocalFetchResult>;
  notifyActionCompleted: (payload: {
    actionSlug: string;
    executionId: string;
    status: 'completed' | 'failed';
    resultData?: unknown;
  }) => void;
  refreshApprovals: (activeConfig: EmbedConfig) => Promise<void>;
  onError: (message: string | null) => void;
}

export async function runLocalFetchStepLoop(params: RunLocalFetchStepParams): Promise<void> {
  const {
    activeConfig,
    initialInstruction,
    identity,
    targetMessageId,
    locale,
    copy,
    nextId,
    setMessages,
    setStatusBanner,
    registerProposal,
    requestHostLocalFetch,
    notifyActionCompleted,
    refreshApprovals,
    onError,
  } = params;

  const upsertAssistantMessage = (nextMsg: Omit<ChatMessage, 'id'>): void => {
    if (targetMessageId) {
      setMessages((prev) =>
        prev.map((m) => (m.id === targetMessageId ? { ...nextMsg, id: m.id } : m)),
      );
      return;
    }
    setMessages((prev) => [...prev, { ...nextMsg, id: nextId() }]);
  };

  let currentInstruction: CopilotLocalFetchEventPayload | null = initialInstruction;

  for (let hop = 0; hop < MAX_LOCAL_FETCH_HOPS && currentInstruction !== null; hop += 1) {
    const activeInstruction = currentInstruction;
    currentInstruction = null;
    setStatusBanner(copy.localFetchRunning);
    // Sequential multi-step Level 1 browser lookups
    // oxlint-disable-next-line no-await-in-loop
    const localResult = await requestHostLocalFetch(activeInstruction);
    // oxlint-disable-next-line no-await-in-loop
    const responseEvent = await copilotEmbedApi.submitLocalResult(
      activeConfig.apiBaseUrl,
      activeInstruction.executionId,
      {
        publicKey: activeConfig.publicKey,
        ok: localResult.ok,
        httpStatus: localResult.httpStatus,
        redactedData: localResult.redactedData,
        errorMessage: localResult.errorMessage,
        identityToken: identity.token ?? undefined,
        browserActorContext: identity.browserActorContext,
      },
    );
    setStatusBanner(null);

    switch (responseEvent.event) {
      case 'step.local_fetch':
        currentInstruction = responseEvent.data;
        break;
      case 'run.action_proposed': {
        const proposal = responseEvent.data;
        registerProposal(proposal);
        upsertAssistantMessage({
          role: 'assistant',
          text: formatProposalIntro(proposal, locale),
          proposal,
        });
        return;
      }
      case 'run.form_fill_proposed':
        upsertAssistantMessage({
          role: 'assistant',
          text: responseEvent.data.summary,
          formFill: responseEvent.data,
        });
        return;
      case 'run.approval_pending':
        upsertAssistantMessage({
          role: 'assistant',
          text: responseEvent.data.summaryText,
          approval: responseEvent.data,
        });
        void refreshApprovals(activeConfig);
        return;
      case 'run.completed': {
        const isWriteAction = Boolean(targetMessageId || responseEvent.data.actionSlug);
        const isFailure = !localResult.ok || responseEvent.data.status === CopilotRunStatus.Failed;
        upsertAssistantMessage({
          role: 'assistant',
          text: responseEvent.data.message || (isFailure ? copy.failedLabel : copy.completedLabel),
          statusLabel: isFailure
            ? copy.failedLabel
            : isWriteAction
              ? copy.completedLabel
              : undefined,
          statusTone: isFailure ? 'error' : 'success',
          actionSlug: responseEvent.data.actionSlug,
          resultData: isWriteAction && !isFailure ? responseEvent.data.resultData : undefined,
        });
        notifyActionCompleted({
          actionSlug: responseEvent.data.actionSlug ?? 'local_action',
          executionId: activeInstruction.executionId,
          status: isFailure ? 'failed' : 'completed',
          resultData: responseEvent.data.resultData,
        });
        return;
      }
      case 'run.error':
        onError(formatCopilotUserError(responseEvent.data, locale));
        return;
      case 'run.clarification':
        upsertAssistantMessage({
          role: 'assistant',
          text: responseEvent.data.message,
          clarificationOptions: responseEvent.data.options,
        });
        return;
      case 'run.message_delta':
        upsertAssistantMessage({ role: 'assistant', text: responseEvent.data.delta });
        return;
      case 'run.started':
      case 'step.lookup':
        return;
    }
  }
}
