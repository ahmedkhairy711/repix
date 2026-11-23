import { ExecutionMode } from '@repix/contracts';
import type {
  CopilotActionProposalDto,
  CopilotClarificationOptionDto,
  CopilotPortalSessionDto,
  ExternalSystemDto,
  WorkspaceKnowledgeActionLinkDto,
  WorkspaceKnowledgeCitationDto,
} from '@repix/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { copilotEmbedApi, streamCopilotRun } from '@/features/copilot-embed/copilot-sse-client';
import { ApiClientError, resolveApiUrl } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import { assistantApi } from './assistant-api';
import {
  createKnowledgeStreamHandler,
  createPortalStreamHandler,
} from './assistant-stream-helpers';
import { useAssistantThreads } from './use-assistant-threads';

export const WORKSPACE_KNOWLEDGE_SYSTEM_ID = '__workspace_knowledge__';

export interface PortalChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  proposal?: CopilotActionProposalDto;
  clarificationOptions?: CopilotClarificationOptionDto[];
  citations?: WorkspaceKnowledgeCitationDto[];
  actions?: WorkspaceKnowledgeActionLinkDto[];
  grounded?: boolean;
  instantSolver?: boolean;
  statusBadge?: 'completed' | 'approval_pending' | 'error';
}

function getApiBaseUrl(): string {
  const resolved = resolveApiUrl('/api/v1');
  if (resolved.startsWith('http')) {
    return resolved.replace(/\/api\/v1\/?$/, '');
  }
  return window.location.origin;
}

export function useAssistantPortal(workspaceId: string | null) {
  const { locale, t } = useLocale();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [systems, setSystems] = useState<ExternalSystemDto[]>([]);
  const [selectedSystemId, setSelectedSystemId] = useState('');
  const [portalSession, setPortalSession] = useState<CopilotPortalSessionDto | null>(null);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [userTokenInput, setUserTokenInput] = useState('');

  const [messages, setMessages] = useState<PortalChatMessage[]>([]);
  const [chatSessionId, setChatSessionId] = useState<string | undefined>(undefined);
  const [running, setRunning] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsAiConfig, setNeedsAiConfig] = useState(false);

  const threadState = useAssistantThreads(workspaceId);

  const counterRef = useRef(0);
  const nextId = useCallback((): string => {
    counterRef.current += 1;
    return `portal-msg-${String(Date.now())}-${String(counterRef.current)}`;
  }, []);

  const isKnowledgeMode = selectedSystemId === WORKSPACE_KNOWLEDGE_SYSTEM_ID;

  const selectSystem = useCallback((nextSystemId: string): void => {
    setSelectedSystemId(nextSystemId);
    setMessages([]);
    setChatSessionId(undefined);
    setErrorMsg(null);
    setNeedsAiConfig(false);
    if (nextSystemId === WORKSPACE_KNOWLEDGE_SYSTEM_ID) {
      setPortalSession(null);
      setBootstrapping(false);
    }
  }, []);

  useEffect(() => {
    if (!workspaceId) {
      return undefined;
    }
    const wsId = workspaceId;
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const list = await assistantApi.listSystems(wsId, controller.signal);
        if (!controller.signal.aborted) {
          const active = list.filter((s) => s.status === 'active');
          setSystems(active);
          const preferred =
            active.find((s) => s.executionMode === ExecutionMode.ServerActAs) ?? active[0];
          setSelectedSystemId(preferred?.id ?? WORKSPACE_KNOWLEDGE_SYSTEM_ID);
          setLoadError(false);
          setLoading(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoadError(true);
          setSelectedSystemId(WORKSPACE_KNOWLEDGE_SYSTEM_ID);
          setLoading(false);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId || !selectedSystemId || selectedSystemId === WORKSPACE_KNOWLEDGE_SYSTEM_ID) {
      return undefined;
    }
    let cancelled = false;
    const wsId = workspaceId;
    async function bootstrap(): Promise<void> {
      setBootstrapping(true);
      setErrorMsg(null);
      setNeedsAiConfig(false);
      try {
        const ps = await assistantApi.createPortalSession(wsId, selectedSystemId);
        if (!cancelled) {
          setPortalSession(ps);
          setMessages([]);
          setChatSessionId(undefined);
        }
      } catch {
        if (!cancelled) {
          setPortalSession(null);
          setErrorMsg(t('assistantSessionError'));
        }
      } finally {
        if (!cancelled) {
          setBootstrapping(false);
        }
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, selectedSystemId, t]);

  const effectiveToken = portalSession?.requiresUserToken
    ? userTokenInput.trim() || undefined
    : (portalSession?.identityToken ?? undefined);

  const canSend = isKnowledgeMode
    ? Boolean(workspaceId) && !running
    : Boolean(portalSession?.portalReady) &&
      (!portalSession?.requiresUserToken || Boolean(userTokenInput.trim())) &&
      !running &&
      !bootstrapping;

  const resetChat = useCallback((): void => {
    setMessages([]);
    setChatSessionId(undefined);
    setErrorMsg(null);
    setNeedsAiConfig(false);
    threadState.setActiveThreadId(null);
  }, [threadState]);

  const selectThread = useCallback(
    async (threadId: string): Promise<void> => {
      setErrorMsg(null);
      setNeedsAiConfig(false);
      try {
        const loaded = await threadState.loadThreadMessages(threadId);
        if (loaded) {
          setMessages(loaded);
        }
      } catch {
        setErrorMsg(t('assistantRunError'));
      }
    },
    [t, threadState],
  );

  const deleteThread = useCallback(
    async (threadId: string): Promise<void> => {
      try {
        const wasActive = await threadState.removeThread(threadId);
        if (wasActive) {
          setMessages([]);
        }
      } catch {
        setErrorMsg(t('assistantRunError'));
      }
    },
    [t, threadState],
  );

  const sendPromptText = useCallback(
    async (rawText: string): Promise<void> => {
      const text = rawText.trim();
      if (!text || !canSend) {
        return;
      }

      if (isKnowledgeMode) {
        if (!workspaceId) {
          return;
        }
        const history = messages
          .filter(
            (m): m is PortalChatMessage & { role: 'user' | 'assistant' } =>
              m.role === 'user' || m.role === 'assistant',
          )
          .slice(-10)
          .map((m) => ({ role: m.role, content: m.text }));

        setRunning(true);
        setErrorMsg(null);
        setNeedsAiConfig(false);
        setMessages((prev) => [...prev, { id: nextId(), role: 'user', text }]);
        try {
          await assistantApi.streamKnowledgeChat(
            workspaceId,
            {
              message: text,
              ...(threadState.activeThreadId ? { threadId: threadState.activeThreadId } : {}),
              locale,
              history,
            },
            createKnowledgeStreamHandler({
              promptText: text,
              nextId,
              setMessages,
              upsertThreadSummary: threadState.upsertThreadSummary,
              setNeedsAiConfig,
              setErrorMsg,
              formatError: (code, fallback) => {
                if (code === 'AI_AUTH_ERROR') {
                  return t('assistantAiAuthError');
                }
                if (code === 'AI_PROVIDER_NOT_CONFIGURED') {
                  return t('assistantAiNotConfiguredError');
                }
                if (code === 'AI_RATE_LIMITED') {
                  return t('assistantAiRateLimitError');
                }
                if (code === 'AI_TIMEOUT') {
                  return t('assistantAiTimeoutError');
                }
                return fallback || t('assistantRunError');
              },
            }),
          );
        } catch (err: unknown) {
          if (
            err instanceof ApiClientError &&
            (err.code === 'AI_PROVIDER_NOT_CONFIGURED' || err.code === 'AI_AUTH_ERROR')
          ) {
            setNeedsAiConfig(true);
            setErrorMsg(
              err.code === 'AI_AUTH_ERROR'
                ? t('assistantAiAuthError')
                : t('assistantAiNotConfiguredError'),
            );
          } else {
            setErrorMsg(err instanceof Error ? err.message : t('assistantRunError'));
          }
        } finally {
          setRunning(false);
        }
        return;
      }

      if (!portalSession) {
        return;
      }

      setRunning(true);
      setErrorMsg(null);
      setNeedsAiConfig(false);
      setMessages((prev) => [
        ...prev.map((m) =>
          m.clarificationOptions ? { ...m, clarificationOptions: undefined } : m,
        ),
        { id: nextId(), role: 'user', text },
      ]);

      try {
        await streamCopilotRun(
          getApiBaseUrl(),
          {
            publicKey: portalSession.publicKey,
            prompt: text,
            ...(chatSessionId ? { sessionId: chatSessionId } : {}),
            locale,
            ...(effectiveToken ? { identityToken: effectiveToken } : {}),
          },
          createPortalStreamHandler({
            locale,
            approvalSubmittedText: t('assistantApprovalSubmitted'),
            nextId,
            setChatSessionId,
            setMessages,
            setStatusBanner,
            setErrorMsg,
          }),
        );
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : t('assistantRunError'));
      } finally {
        setStatusBanner(null);
        setRunning(false);
      }
    },
    [
      canSend,
      chatSessionId,
      effectiveToken,
      isKnowledgeMode,
      locale,
      messages,
      nextId,
      portalSession,
      t,
      threadState,
      workspaceId,
    ],
  );

  const confirmProposal = useCallback(
    async (proposal: CopilotActionProposalDto): Promise<void> => {
      if (!portalSession || confirmingId) {
        return;
      }
      setConfirmingId(proposal.executionId);
      setErrorMsg(null);
      try {
        const result = await copilotEmbedApi.confirmExecution(
          getApiBaseUrl(),
          proposal.executionId,
          {
            publicKey: portalSession.publicKey,
            confirmationToken: proposal.confirmationToken,
            ...(effectiveToken ? { identityToken: effectiveToken } : {}),
          },
        );
        if (result.event === 'run.completed') {
          setMessages((prev) => [
            ...prev,
            {
              id: nextId(),
              role: 'assistant',
              text: result.data.message,
              statusBadge: 'completed',
            },
          ]);
        } else if (result.event === 'run.error') {
          setErrorMsg(result.data.message);
        }
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : t('assistantRunError'));
      } finally {
        setConfirmingId(null);
      }
    },
    [confirmingId, effectiveToken, nextId, portalSession, t],
  );

  return {
    loading,
    loadError,
    systems,
    isKnowledgeMode,
    selectedSystemId,
    setSelectedSystemId: selectSystem,
    portalSession,
    bootstrapping,
    userTokenInput,
    setUserTokenInput,
    messages,
    running,
    statusBanner,
    confirmingId,
    errorMsg,
    needsAiConfig,
    canSend,
    threads: threadState.threads,
    threadsLoading: threadState.threadsLoading,
    activeThreadId: threadState.activeThreadId,
    selectThread,
    deleteThread,
    resetChat,
    sendPromptText,
    confirmProposal,
  };
}
