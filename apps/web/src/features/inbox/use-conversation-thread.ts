import {
  AiHandoffReason,
  AuthErrorCode,
  type AiDraftSourceDto,
  type ConversationDetailDto,
  type ConversationStatus,
  type MessageDto,
} from '@repix/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import type { MessageKey } from '@/lib/i18n/messages';
import { inboxApi } from './inbox-api';
import { announceInboxRead } from './use-unread-conversations';

const POLL_MS = 4_000;

function withMessage(detail: ConversationDetailDto, message: MessageDto): ConversationDetailDto {
  const others = detail.messages.filter((item) => item.id !== message.id);
  return { ...detail, messages: [...others, message] };
}

function sendErrorKey(error: unknown): MessageKey {
  if (error instanceof ApiClientError) {
    if (error.code === AuthErrorCode.ReplyWindowClosed) {
      return 'inboxReplyWindowClosed';
    }
    if (error.code === AuthErrorCode.ChannelUnavailable) {
      return 'inboxChannelUnavailable';
    }
  }
  return 'inboxSendError';
}

function wasRejected(error: unknown): boolean {
  return error instanceof ApiClientError && error.status >= 400 && error.status < 500;
}

const HANDOFF_MESSAGE_KEYS: Record<AiHandoffReason, MessageKey> = {
  [AiHandoffReason.CustomerRequestedHuman]: 'inboxAiHandoffHuman',
  [AiHandoffReason.SensitiveOrMedical]: 'inboxAiHandoffSensitive',
  [AiHandoffReason.ConversationClosed]: 'inboxAiHandoffClosed',
  [AiHandoffReason.NoGroundedKnowledge]: 'inboxAiHandoffNoKb',
  [AiHandoffReason.None]: 'inboxAiHandoffNoKb',
};

interface UseConversationThreadOptions {
  workspaceId: string;
  conversationId: string;
  liveRefreshKey?: number;
  onChanged: () => void;
  onAfterDraftApplied: (focusComposer: boolean) => void;
}

export function useConversationThread({
  workspaceId,
  conversationId,
  liveRefreshKey = 0,
  onChanged,
  onAfterDraftApplied,
}: UseConversationThreadOptions) {
  const [detail, setDetail] = useState<ConversationDetailDto | null>(null);
  const [loadError, setLoadError] = useState(false);
  const reloadRef = useRef<(() => void) | null>(null);
  const [draft, setDraft] = useState('');
  const [clientMessageId, setClientMessageId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [updatingAiState, setUpdatingAiState] = useState(false);
  const [suggestingAi, setSuggestingAi] = useState(false);
  const [aiSources, setAiSources] = useState<AiDraftSourceDto[]>([]);
  const [aiHandoffNotice, setAiHandoffNotice] = useState<MessageKey | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load(): Promise<void> {
      try {
        const loaded = await inboxApi.get(workspaceId, conversationId, controller.signal);
        if (!controller.signal.aborted) {
          setDetail(loaded);
          setLoadError(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoadError(true);
        }
      }
      if (!controller.signal.aborted) {
        timer = setTimeout(() => {
          void load();
        }, POLL_MS);
      }
    }
    reloadRef.current = () => {
      clearTimeout(timer);
      void load();
    };
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
      reloadRef.current = null;
    };
  }, [workspaceId, conversationId]);

  const reload = useCallback((): void => {
    reloadRef.current?.();
  }, []);

  useEffect(() => {
    if (liveRefreshKey > 0) {
      reloadRef.current?.();
    }
  }, [liveRefreshKey]);

  const unreadCount = detail?.conversation.unreadCount ?? 0;

  useEffect(() => {
    if (unreadCount === 0 || document.hidden) {
      return;
    }
    inboxApi
      .markRead(workspaceId, conversationId)
      .then(() => {
        setDetail((current) =>
          current
            ? { ...current, conversation: { ...current.conversation, unreadCount: 0 } }
            : current,
        );
        announceInboxRead();
        onChanged();
        return undefined;
      })
      .catch(() => undefined);
  }, [workspaceId, conversationId, unreadCount, onChanged]);

  const send = useCallback(async (): Promise<void> => {
    const text = draft.trim();
    if (!text || sending) {
      return;
    }
    const id = clientMessageId ?? crypto.randomUUID();
    setClientMessageId(id);
    setSending(true);
    setNotice(null);
    try {
      const message = await inboxApi.send(workspaceId, conversationId, {
        text,
        clientMessageId: id,
      });
      haptic('success');
      setDetail((current) => (current ? withMessage(current, message) : current));
      setDraft('');
      setAiSources([]);
      setAiHandoffNotice(null);
      setClientMessageId(null);
      onAfterDraftApplied(false);
      onChanged();
    } catch (error: unknown) {
      haptic('error');
      setNotice(sendErrorKey(error));
      if (wasRejected(error)) {
        setClientMessageId(null);
        reload();
      }
    } finally {
      setSending(false);
    }
  }, [
    clientMessageId,
    conversationId,
    draft,
    onAfterDraftApplied,
    onChanged,
    reload,
    sending,
    workspaceId,
  ]);

  const retry = useCallback(
    async (messageId: string): Promise<void> => {
      setRetryingId(messageId);
      try {
        const message = await inboxApi.retry(workspaceId, conversationId, messageId);
        setDetail((current) => (current ? withMessage(current, message) : current));
      } catch {
        haptic('error');
        setNotice('inboxSendError');
      } finally {
        setRetryingId(null);
      }
    },
    [conversationId, workspaceId],
  );

  const changeStatus = useCallback(
    async (status: ConversationStatus): Promise<void> => {
      if (!detail || status === detail.conversation.status) {
        return;
      }
      setUpdatingStatus(true);
      setNotice(null);
      try {
        const conversation = await inboxApi.updateStatus(workspaceId, conversationId, {
          status,
          expectedVersion: detail.conversation.version,
        });
        haptic('success');
        setDetail((current) => (current ? { ...current, conversation } : current));
        onChanged();
      } catch (error: unknown) {
        haptic('error');
        const conflict =
          error instanceof ApiClientError &&
          error.code === AuthErrorCode.ConversationVersionConflict;
        setNotice(conflict ? 'inboxStatusConflict' : 'inboxStatusUpdateError');
        reload();
      } finally {
        setUpdatingStatus(false);
      }
    },
    [conversationId, detail, onChanged, reload, workspaceId],
  );

  const toggleAiPaused = useCallback(
    async (aiPaused: boolean): Promise<void> => {
      if (!detail || updatingAiState) {
        return;
      }
      setUpdatingAiState(true);
      setNotice(null);
      try {
        const conversation = await inboxApi.updateAiState(workspaceId, conversationId, {
          aiPaused,
          expectedVersion: detail.conversation.version,
        });
        haptic('success');
        setDetail((current) => (current ? { ...current, conversation } : current));
        onChanged();
      } catch (error: unknown) {
        haptic('error');
        const conflict =
          error instanceof ApiClientError &&
          error.code === AuthErrorCode.ConversationVersionConflict;
        setNotice(conflict ? 'inboxStatusConflict' : 'inboxStatusUpdateError');
        reload();
      } finally {
        setUpdatingAiState(false);
      }
    },
    [conversationId, detail, onChanged, reload, updatingAiState, workspaceId],
  );

  const suggestAiDraft = useCallback(async (): Promise<void> => {
    if (!detail || suggestingAi) {
      return;
    }
    setSuggestingAi(true);
    setNotice(null);
    setAiHandoffNotice(null);
    try {
      const result = await inboxApi.suggestAiReply(workspaceId, conversationId, {
        expectedVersion: detail.conversation.version,
      });
      if (result.handoffRecommended || !result.suggestedReply) {
        haptic('tap');
        setAiSources([]);
        setAiHandoffNotice(HANDOFF_MESSAGE_KEYS[result.handoffReason]);
        return;
      }
      haptic('success');
      setDraft(result.suggestedReply);
      setClientMessageId(null);
      setAiSources(result.sources);
      onAfterDraftApplied(true);
    } catch (error: unknown) {
      haptic('error');
      const conflict =
        error instanceof ApiClientError && error.code === AuthErrorCode.ConversationVersionConflict;
      setNotice(conflict ? 'inboxStatusConflict' : 'inboxAiSuggestError');
      if (conflict) {
        reload();
      }
    } finally {
      setSuggestingAi(false);
    }
  }, [conversationId, detail, onAfterDraftApplied, reload, suggestingAi, workspaceId]);

  const updateDraft = useCallback((value: string): void => {
    setDraft(value);
    setClientMessageId(null);
  }, []);

  return {
    detail,
    loadError,
    draft,
    updateDraft,
    sending,
    notice,
    retryingId,
    updatingStatus,
    updatingAiState,
    suggestingAi,
    aiSources,
    setAiSources,
    aiHandoffNotice,
    reload,
    send,
    retry,
    changeStatus,
    toggleAiPaused,
    suggestAiDraft,
  };
}
