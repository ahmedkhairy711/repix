import type {
  AssistantThreadDetailDto,
  AssistantThreadSummaryDto,
  CopilotPortalSessionDto,
  ExternalSystemDto,
  KnowledgeChatStreamEvent,
  WorkspaceKnowledgeActionLinkDto,
  WorkspaceKnowledgeChatInput,
  WorkspaceKnowledgeChatResponseDto,
  WorkspaceKnowledgeCitationDto,
} from '@repix/contracts';
import { ApiClientError, apiRequest, resolveApiUrl } from '@/lib/api-client';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCitationType(value: unknown): value is WorkspaceKnowledgeCitationDto['type'] {
  return (
    value === 'service' ||
    value === 'faq' ||
    value === 'policy' ||
    value === 'branch' ||
    value === 'closure' ||
    value === 'profile'
  );
}

function parseStreamCitations(raw: unknown): WorkspaceKnowledgeCitationDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: WorkspaceKnowledgeCitationDto[] = [];
  for (const item of raw) {
    if (
      isRecord(item) &&
      typeof item['id'] === 'string' &&
      typeof item['title'] === 'string' &&
      isCitationType(item['type'])
    ) {
      out.push({ id: item['id'], title: item['title'], type: item['type'] });
    }
  }
  return out;
}

function parseStreamActions(raw: unknown): WorkspaceKnowledgeActionLinkDto[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const out: WorkspaceKnowledgeActionLinkDto[] = [];
  for (const item of raw) {
    if (isRecord(item) && typeof item['label'] === 'string' && typeof item['to'] === 'string') {
      const v = item['variant'];
      out.push({
        label: item['label'],
        to: item['to'],
        ...(v === 'primary' || v === 'outline' ? { variant: v } : {}),
      });
    }
  }
  return out;
}

function parseCompletedPayload(parsed: Record<string, unknown>): KnowledgeChatStreamEvent | null {
  if (typeof parsed['reply'] !== 'string') {
    return null;
  }
  const actions = parseStreamActions(parsed['actions']);
  return {
    event: 'message.completed',
    data: {
      ...(typeof parsed['threadId'] === 'string' ? { threadId: parsed['threadId'] } : {}),
      reply: parsed['reply'],
      citations: parseStreamCitations(parsed['citations']),
      ...(actions ? { actions } : {}),
      grounded: Boolean(parsed['grounded']),
      provider: typeof parsed['provider'] === 'string' ? parsed['provider'] : null,
      model: typeof parsed['model'] === 'string' ? parsed['model'] : null,
    },
  };
}

function parseSseFrame(frame: string): KnowledgeChatStreamEvent | null {
  let eventName = '';
  const dataLines: string[] = [];
  for (const line of frame.split(/\r?\n/)) {
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trim());
    }
  }
  if (!eventName || dataLines.length === 0) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(dataLines.join('\n'));
    if (!isRecord(parsed)) {
      return null;
    }
    switch (eventName) {
      case 'thread.ready':
        return typeof parsed['threadId'] === 'string' && typeof parsed['title'] === 'string'
          ? {
              event: 'thread.ready',
              data: { threadId: parsed['threadId'], title: parsed['title'] },
            }
          : null;
      case 'message.delta':
        return typeof parsed['delta'] === 'string'
          ? { event: 'message.delta', data: { delta: parsed['delta'] } }
          : null;
      case 'message.completed':
        return parseCompletedPayload(parsed);
      case 'message.error':
        return typeof parsed['message'] === 'string'
          ? {
              event: 'message.error',
              data: {
                code: typeof parsed['code'] === 'string' ? parsed['code'] : 'STREAM_ERROR',
                message: parsed['message'],
              },
            }
          : null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export const assistantApi = {
  listSystems(workspaceId: string, signal?: AbortSignal): Promise<ExternalSystemDto[]> {
    return apiRequest<ExternalSystemDto[]>(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/external-systems`,
      { signal },
    );
  },

  createPortalSession(workspaceId: string, systemId: string): Promise<CopilotPortalSessionDto> {
    return apiRequest<CopilotPortalSessionDto>(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/copilot/portal-session`,
      { method: 'POST', body: { systemId } },
    );
  },

  sendKnowledgeChat(
    workspaceId: string,
    input: WorkspaceKnowledgeChatInput,
  ): Promise<WorkspaceKnowledgeChatResponseDto> {
    return apiRequest<WorkspaceKnowledgeChatResponseDto>(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/copilot/knowledge-chat`,
      { method: 'POST', body: input },
    );
  },

  async streamKnowledgeChat(
    workspaceId: string,
    input: WorkspaceKnowledgeChatInput,
    onEvent: (event: KnowledgeChatStreamEvent) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const url = resolveApiUrl(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/copilot/knowledge-chat/stream`,
    );
    const response = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        'X-Repix-Client': 'web',
      },
      body: JSON.stringify(input),
      signal,
    });

    if (!response.ok || !response.body) {
      throw new ApiClientError(response.status, {
        code: 'STREAM_FAILED',
        message: `HTTP ${String(response.status)}`,
      });
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    const pump = async (): Promise<void> => {
      const { value, done } = await reader.read();
      if (done) {
        if (buffer.trim()) {
          const tail = parseSseFrame(buffer);
          if (tail) {
            onEvent(tail);
          }
        }
        return;
      }
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() ?? '';
      for (const frame of parts) {
        const evt = parseSseFrame(frame);
        if (evt) {
          onEvent(evt);
        }
      }
      await pump();
    };

    await pump();
  },

  listThreads(workspaceId: string, signal?: AbortSignal): Promise<AssistantThreadSummaryDto[]> {
    return apiRequest<AssistantThreadSummaryDto[]>(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/copilot/threads`,
      { signal },
    );
  },

  getThread(
    workspaceId: string,
    threadId: string,
    signal?: AbortSignal,
  ): Promise<AssistantThreadDetailDto> {
    return apiRequest<AssistantThreadDetailDto>(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/copilot/threads/${encodeURIComponent(threadId)}`,
      { signal },
    );
  },

  deleteThread(workspaceId: string, threadId: string): Promise<void> {
    return apiRequest<void>(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/copilot/threads/${encodeURIComponent(threadId)}`,
      { method: 'DELETE' },
    );
  },
};
