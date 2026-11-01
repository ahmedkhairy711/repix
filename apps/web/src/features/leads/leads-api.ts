import type {
  AddLeadNoteInput,
  ConversationLeadDto,
  CreateLeadInput,
  LeadDetailDto,
  LeadListDto,
  LeadStatus,
  UpdateLeadInput,
} from '@repix/contracts';
import { apiRequest } from '@/lib/api-client';

const workspaceBase = (workspaceId: string): string =>
  `/api/v1/workspaces/${encodeURIComponent(workspaceId)}`;

export const leadsApi = {
  forConversation(
    workspaceId: string,
    conversationId: string,
    signal?: AbortSignal,
  ): Promise<ConversationLeadDto> {
    return apiRequest<ConversationLeadDto>(
      `${workspaceBase(workspaceId)}/conversations/${encodeURIComponent(conversationId)}/lead`,
      { signal },
    );
  },

  create(
    workspaceId: string,
    conversationId: string,
    input: CreateLeadInput,
  ): Promise<LeadDetailDto> {
    return apiRequest<LeadDetailDto>(
      `${workspaceBase(workspaceId)}/conversations/${encodeURIComponent(conversationId)}/lead`,
      { method: 'POST', body: input },
    );
  },

  list(workspaceId: string, status: LeadStatus | null, signal?: AbortSignal): Promise<LeadListDto> {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<LeadListDto>(`${workspaceBase(workspaceId)}/leads${query}`, { signal });
  },

  update(workspaceId: string, leadId: string, input: UpdateLeadInput): Promise<LeadDetailDto> {
    return apiRequest<LeadDetailDto>(
      `${workspaceBase(workspaceId)}/leads/${encodeURIComponent(leadId)}`,
      { method: 'PATCH', body: input },
    );
  },

  addNote(workspaceId: string, leadId: string, input: AddLeadNoteInput): Promise<LeadDetailDto> {
    return apiRequest<LeadDetailDto>(
      `${workspaceBase(workspaceId)}/leads/${encodeURIComponent(leadId)}/notes`,
      { method: 'POST', body: input },
    );
  },
};
