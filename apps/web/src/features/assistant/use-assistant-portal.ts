import { ExecutionMode } from '@repix/contracts';
import type {
  CopilotActionProposalDto,
  CopilotClarificationOptionDto,
  CopilotPortalSessionDto,
  ExternalSystemDto,
} from '@repix/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { copilotEmbedApi, streamCopilotRun } from '@/features/copilot-embed/copilot-sse-client';
import { resolveApiUrl } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import { assistantApi } from './assistant-api';

export interface PortalChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  proposal?: CopilotActionProposalDto;
  clarificationOptions?: CopilotClarificationOptionDto[];
  statusBadge?: 'completed' | 'approval_pending' | 'error';
}

function getApiBaseUrl(): string {
  const resolved = resolveApiUrl('/api/v1');
  if (resolved.startsWith('http')) {
    return resolved.replace(/\/api\/v1\/?$/, '');
  }
  return window.location.origin;
}

function appendPortalDelta(
  messages: PortalChatMessage[],
  targetId: string,
  delta: string,
): PortalChatMessage[] {
  return messages.map((m) => (m.id === targetId ? { ...m, text: `${m.text}${delta}` } : m));
}

function markPortalCompleted(messages: PortalChatMessage[], targetId: string): PortalChatMessage[] {
  return messages.map((m) => (m.id === targetId ? { ...m, statusBadge: 'completed' } : m));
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
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const counterRef = useRef(0);
  const nextId = useCallback((): string => {
    counterRef.current += 1;
    return `portal-msg-${String(Date.now())}-${String(counterRef.current)}`;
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
          setSelectedSystemId(preferred?.id ?? '');
          setLoadError(false);
          setLoading(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoadError(true);
          setLoading(false);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId || !selectedSystemId) {
      return undefined;
    }
    let cancelled = false;
    const wsId = workspaceId;
    async function bootstrap(): Promise<void> {
      setBootstrapping(true);
      setErrorMsg(null);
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

  const canSend =
    Boolean(portalSession?.portalReady) &&
    (!portalSession?.requiresUserToken || Boolean(userTokenInput.trim())) &&
    !running &&
    !bootstrapping;

  const resetChat = useCallback((): void => {
    setMessages([]);
    setChatSessionId(undefined);
  }, []);

  const sendPromptText = useCallback(
    async (rawText: string): Promise<void> => {
      const text = rawText.trim();
      if (!text || !portalSession || !canSend) {
        return;
      }

      setRunning(true);
      setErrorMsg(null);
      setMessages((prev) => [
        ...prev.map((m) =>
          m.clarificationOptions ? { ...m, clarificationOptions: undefined } : m,
        ),
        { id: nextId(), role: 'user', text },
      ]);

      let streamedId: string | null = null;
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
          (sse) => {
            switch (sse.event) {
              case 'run.started':
                setChatSessionId(sse.data.sessionId);
                break;
              case 'run.message_delta':
                if (!streamedId) {
                  const id = nextId();
                  streamedId = id;
                  setMessages((prev) => [...prev, { id, role: 'assistant', text: sse.data.delta }]);
                } else {
                  const targetId = streamedId;
                  setMessages((prev) => appendPortalDelta(prev, targetId, sse.data.delta));
                }
                break;
              case 'run.clarification':
                setMessages((prev) => [
                  ...prev,
                  {
                    id: nextId(),
                    role: 'assistant',
                    text: sse.data.message,
                    clarificationOptions: sse.data.options,
                  },
                ]);
                break;
              case 'run.action_proposed':
                setMessages((prev) => [
                  ...prev,
                  {
                    id: nextId(),
                    role: 'assistant',
                    text: locale === 'ar' ? sse.data.displayNameAr : sse.data.displayNameEn,
                    proposal: sse.data,
                  },
                ]);
                break;
              case 'run.approval_pending':
                setMessages((prev) => [
                  ...prev,
                  {
                    id: nextId(),
                    role: 'assistant',
                    text: t('assistantApprovalSubmitted'),
                    statusBadge: 'approval_pending',
                  },
                ]);
                break;
              case 'run.completed':
                if (streamedId) {
                  const targetId = streamedId;
                  setMessages((prev) => markPortalCompleted(prev, targetId));
                } else if (sse.data.message) {
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: nextId(),
                      role: 'assistant',
                      text: sse.data.message,
                      statusBadge: 'completed',
                    },
                  ]);
                }
                break;
              case 'run.error':
                setErrorMsg(sse.data.message);
                break;
              case 'step.lookup':
              case 'step.local_fetch':
                break;
            }
          },
        );
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : t('assistantRunError'));
      } finally {
        setRunning(false);
      }
    },
    [canSend, chatSessionId, effectiveToken, locale, nextId, portalSession, t],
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
    selectedSystemId,
    setSelectedSystemId,
    portalSession,
    bootstrapping,
    userTokenInput,
    setUserTokenInput,
    messages,
    running,
    confirmingId,
    errorMsg,
    canSend,
    resetChat,
    sendPromptText,
    confirmProposal,
  };
}
