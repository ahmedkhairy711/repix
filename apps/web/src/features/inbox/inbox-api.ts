import type {
  ConversationDetailDto,
  ConversationListDto,
  ConversationStatus,
  ConversationSummaryDto,
  MessageDto,
  SendMessageInput,
  SuggestAiReplyInput,
  SuggestAiReplyResultDto,
  UnreadSummaryDto,
  UpdateConversationAiStateInput,
  UpdateConversationStatusInput,
} from '@repix/contracts';
import { apiRequest, apiRequestVoid, resolveApiUrl } from '@/lib/api-client';

const base = (workspaceId: string): string =>
  `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/conversations`;

export interface ListConversationsParams {
  status: ConversationStatus;
  q?: string;
  cursor?: string;
}

export const inboxApi = {
  list(
    workspaceId: string,
    params: ListConversationsParams,
    signal?: AbortSignal,
  ): Promise<ConversationListDto> {
    const query = new URLSearchParams({ status: params.status });
    if (params.q) {
      query.set('q', params.q);
    }
    if (params.cursor) {
      query.set('cursor', params.cursor);
    }
    return apiRequest<ConversationListDto>(`${base(workspaceId)}?${query.toString()}`, { signal });
  },

  unread(workspaceId: string, signal?: AbortSignal): Promise<UnreadSummaryDto> {
    return apiRequest<UnreadSummaryDto>(`${base(workspaceId)}/unread`, { signal });
  },

  markRead(workspaceId: string, conversationId: string): Promise<void> {
    return apiRequestVoid(`${base(workspaceId)}/${encodeURIComponent(conversationId)}/read`, {
      method: 'POST',
    });
  },

  /** Image bytes are fetched from the channel by the API; the session cookie authorizes it. */
  attachmentUrl(
    workspaceId: string,
    conversationId: string,
    messageId: string,
    index: number,
  ): string {
    return resolveApiUrl(
      `${base(workspaceId)}/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/attachments/${String(index)}`,
    );
  },

  get(
    workspaceId: string,
    conversationId: string,
    signal?: AbortSignal,
  ): Promise<ConversationDetailDto> {
    return apiRequest<ConversationDetailDto>(
      `${base(workspaceId)}/${encodeURIComponent(conversationId)}`,
      { signal },
    );
  },

  send(workspaceId: string, conversationId: string, input: SendMessageInput): Promise<MessageDto> {
    return apiRequest<MessageDto>(
      `${base(workspaceId)}/${encodeURIComponent(conversationId)}/messages`,
      { method: 'POST', body: input },
    );
  },

  retry(workspaceId: string, conversationId: string, messageId: string): Promise<MessageDto> {
    return apiRequest<MessageDto>(
      `${base(workspaceId)}/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/retry`,
      { method: 'POST' },
    );
  },

  updateStatus(
    workspaceId: string,
    conversationId: string,
    input: UpdateConversationStatusInput,
  ): Promise<ConversationSummaryDto> {
    return apiRequest<ConversationSummaryDto>(
      `${base(workspaceId)}/${encodeURIComponent(conversationId)}`,
      { method: 'PATCH', body: input },
    );
  },

  suggestAiReply(
    workspaceId: string,
    conversationId: string,
    input: SuggestAiReplyInput = {},
  ): Promise<SuggestAiReplyResultDto> {
    return apiRequest<SuggestAiReplyResultDto>(
      `${base(workspaceId)}/${encodeURIComponent(conversationId)}/ai-suggest`,
      { method: 'POST', body: input },
    );
  },

  updateAiState(
    workspaceId: string,
    conversationId: string,
    input: UpdateConversationAiStateInput,
  ): Promise<ConversationSummaryDto> {
    return apiRequest<ConversationSummaryDto>(
      `${base(workspaceId)}/${encodeURIComponent(conversationId)}/ai-state`,
      { method: 'PATCH', body: input },
    );
  },
};
