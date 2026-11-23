import type { CopilotSseEvent, KnowledgeChatStreamEvent, LanguageCode } from '@repix/contracts';
import type { Dispatch, SetStateAction } from 'react';
import type { PortalChatMessage } from './use-assistant-portal';

export function appendPortalDelta(
  messages: PortalChatMessage[],
  targetId: string,
  delta: string,
): PortalChatMessage[] {
  return messages.map((m) => (m.id === targetId ? { ...m, text: `${m.text}${delta}` } : m));
}

export function markPortalCompleted(
  messages: PortalChatMessage[],
  targetId: string,
): PortalChatMessage[] {
  return messages.map((m) => (m.id === targetId ? { ...m, statusBadge: 'completed' } : m));
}

export interface KnowledgeStreamHandlerContext {
  promptText: string;
  nextId: () => string;
  setMessages: Dispatch<SetStateAction<PortalChatMessage[]>>;
  upsertThreadSummary: (threadId: string, title: string) => void;
  setNeedsAiConfig: (value: boolean) => void;
  setErrorMsg: (value: string | null) => void;
  formatError: (code: string, fallbackMessage: string) => string;
}

export function createKnowledgeStreamHandler(
  ctx: KnowledgeStreamHandlerContext,
): (evt: KnowledgeChatStreamEvent) => void {
  let streamedId: string | null = null;

  return (evt) => {
    switch (evt.event) {
      case 'thread.ready':
        ctx.upsertThreadSummary(evt.data.threadId, evt.data.title);
        break;
      case 'message.delta':
        if (!streamedId) {
          const id = ctx.nextId();
          streamedId = id;
          ctx.setMessages((prev) => [...prev, { id, role: 'assistant', text: evt.data.delta }]);
        } else {
          const targetId = streamedId;
          ctx.setMessages((prev) => appendPortalDelta(prev, targetId, evt.data.delta));
        }
        break;
      case 'message.completed': {
        const isSolver = evt.data.provider === 'deterministic-solver';
        if (evt.data.threadId) {
          ctx.upsertThreadSummary(evt.data.threadId, ctx.promptText);
        }
        if (streamedId) {
          const targetId = streamedId;
          ctx.setMessages((prev) =>
            prev.map((m) =>
              m.id === targetId
                ? {
                    ...m,
                    text: evt.data.reply || m.text,
                    citations: evt.data.citations,
                    ...(evt.data.actions ? { actions: evt.data.actions } : {}),
                    grounded: evt.data.grounded,
                    ...(isSolver ? { instantSolver: true } : {}),
                  }
                : m,
            ),
          );
        } else {
          ctx.setMessages((prev) => [
            ...prev,
            {
              id: ctx.nextId(),
              role: 'assistant',
              text: evt.data.reply,
              citations: evt.data.citations,
              ...(evt.data.actions ? { actions: evt.data.actions } : {}),
              grounded: evt.data.grounded,
              ...(isSolver ? { instantSolver: true } : {}),
            },
          ]);
        }
        break;
      }
      case 'message.error':
        if (evt.data.code === 'AI_PROVIDER_NOT_CONFIGURED' || evt.data.code === 'AI_AUTH_ERROR') {
          ctx.setNeedsAiConfig(true);
        }
        ctx.setErrorMsg(ctx.formatError(evt.data.code, evt.data.message));
        break;
    }
  };
}

export interface PortalStreamHandlerContext {
  locale: LanguageCode;
  approvalSubmittedText: string;
  nextId: () => string;
  setChatSessionId: (sessionId: string) => void;
  setMessages: Dispatch<SetStateAction<PortalChatMessage[]>>;
  setStatusBanner?: (value: string | null) => void;
  setErrorMsg: (value: string | null) => void;
}

export function createPortalStreamHandler(
  ctx: PortalStreamHandlerContext,
): (sse: CopilotSseEvent) => void {
  let streamedId: string | null = null;

  return (sse) => {
    switch (sse.event) {
      case 'run.started':
        ctx.setChatSessionId(sse.data.sessionId);
        break;
      case 'run.message_delta':
        if (!streamedId) {
          const id = ctx.nextId();
          streamedId = id;
          ctx.setMessages((prev) => [...prev, { id, role: 'assistant', text: sse.data.delta }]);
        } else {
          const targetId = streamedId;
          ctx.setMessages((prev) => appendPortalDelta(prev, targetId, sse.data.delta));
        }
        break;
      case 'run.clarification':
        ctx.setMessages((prev) => [
          ...prev,
          {
            id: ctx.nextId(),
            role: 'assistant',
            text: sse.data.message,
            clarificationOptions: sse.data.options,
          },
        ]);
        break;
      case 'run.action_proposed':
        ctx.setMessages((prev) => [
          ...prev,
          {
            id: ctx.nextId(),
            role: 'assistant',
            text: ctx.locale === 'ar' ? sse.data.displayNameAr : sse.data.displayNameEn,
            proposal: sse.data,
          },
        ]);
        break;
      case 'run.approval_pending':
        ctx.setMessages((prev) => [
          ...prev,
          {
            id: ctx.nextId(),
            role: 'assistant',
            text: ctx.approvalSubmittedText,
            statusBadge: 'approval_pending',
          },
        ]);
        break;
      case 'run.completed':
        ctx.setStatusBanner?.(null);
        if (streamedId) {
          const targetId = streamedId;
          ctx.setMessages((prev) => markPortalCompleted(prev, targetId));
        } else if (sse.data.message) {
          ctx.setMessages((prev) => [
            ...prev,
            {
              id: ctx.nextId(),
              role: 'assistant',
              text: sse.data.message,
              statusBadge: 'completed',
            },
          ]);
        }
        break;
      case 'run.error':
        ctx.setStatusBanner?.(null);
        ctx.setErrorMsg(sse.data.message);
        break;
      case 'step.lookup':
        ctx.setStatusBanner?.(
          sse.data.state === 'running'
            ? ctx.locale === 'ar'
              ? `جارٍ البحث في البيانات (${sse.data.displayName})…`
              : `Looking up records (${sse.data.displayName})…`
            : null,
        );
        break;
      case 'step.local_fetch':
      case 'run.form_fill_proposed':
        break;
    }
  };
}
