import type {
  BusinessProfileDto,
  CreateKnowledgeEntryInput,
  KnowledgeEntryDto,
  KnowledgeListDto,
  KnowledgeListQuery,
  KnowledgePreviewDto,
  SeedSampleKnowledgeResultDto,
  UpdateKnowledgeEntryInput,
} from '@repix/contracts';
import { apiRequest } from '@/lib/api-client';

const base = (workspaceId: string): string =>
  `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/knowledge`;

export type KnowledgeAction = 'approve' | 'discard-changes' | 'archive' | 'restore';

export const knowledgeApi = {
  list(
    workspaceId: string,
    query: KnowledgeListQuery,
    signal?: AbortSignal,
  ): Promise<KnowledgeListDto> {
    const params = new URLSearchParams();
    if (query.type) {
      params.set('type', query.type);
    }
    if (query.state) {
      params.set('state', query.state);
    }
    if (query.q) {
      params.set('q', query.q);
    }
    const search = params.toString();
    return apiRequest<KnowledgeListDto>(`${base(workspaceId)}${search ? `?${search}` : ''}`, {
      signal,
    });
  },

  get(workspaceId: string, entryId: string): Promise<KnowledgeEntryDto> {
    return apiRequest<KnowledgeEntryDto>(`${base(workspaceId)}/${encodeURIComponent(entryId)}`);
  },

  /** The business profile the assistant always knows; shown beside preview results. */
  profile(workspaceId: string, signal?: AbortSignal): Promise<BusinessProfileDto> {
    return apiRequest<BusinessProfileDto>(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/business-profile`,
      { signal },
    );
  },

  create(workspaceId: string, input: CreateKnowledgeEntryInput): Promise<KnowledgeEntryDto> {
    return apiRequest<KnowledgeEntryDto>(base(workspaceId), { method: 'POST', body: input });
  },

  update(
    workspaceId: string,
    entryId: string,
    input: UpdateKnowledgeEntryInput,
  ): Promise<KnowledgeEntryDto> {
    return apiRequest<KnowledgeEntryDto>(`${base(workspaceId)}/${encodeURIComponent(entryId)}`, {
      method: 'PATCH',
      body: input,
    });
  },

  act(
    workspaceId: string,
    entryId: string,
    action: KnowledgeAction,
    expectedVersion: number,
  ): Promise<KnowledgeEntryDto> {
    return apiRequest<KnowledgeEntryDto>(
      `${base(workspaceId)}/${encodeURIComponent(entryId)}/${action}`,
      { method: 'POST', body: { expectedVersion } },
    );
  },

  preview(workspaceId: string, question: string): Promise<KnowledgePreviewDto> {
    return apiRequest<KnowledgePreviewDto>(`${base(workspaceId)}/preview`, {
      method: 'POST',
      body: { question },
    });
  },

  seedSample(workspaceId: string): Promise<SeedSampleKnowledgeResultDto> {
    return apiRequest<SeedSampleKnowledgeResultDto>(`${base(workspaceId)}/seed-sample`, {
      method: 'POST',
      body: {},
    });
  },
};
