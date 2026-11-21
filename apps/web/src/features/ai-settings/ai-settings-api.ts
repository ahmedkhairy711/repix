import type {
  AiCatalogDto,
  AiConnectionTestResultDto,
  MonthlyAiUsageSummaryDto,
  TestAiConnectionInput,
  UpdateWorkspaceAiConfigInput,
  WorkspaceAiConfigDto,
} from '@repix/contracts';
import { apiRequest } from '@/lib/api-client';

const base = (workspaceId: string): string =>
  `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/ai`;

export const aiSettingsApi = {
  getCatalog(workspaceId: string, signal?: AbortSignal): Promise<AiCatalogDto> {
    return apiRequest<AiCatalogDto>(`${base(workspaceId)}/catalog`, { signal });
  },

  getConfig(workspaceId: string, signal?: AbortSignal): Promise<WorkspaceAiConfigDto> {
    return apiRequest<WorkspaceAiConfigDto>(`${base(workspaceId)}/config`, { signal });
  },

  updateConfig(
    workspaceId: string,
    input: UpdateWorkspaceAiConfigInput,
  ): Promise<WorkspaceAiConfigDto> {
    return apiRequest<WorkspaceAiConfigDto>(`${base(workspaceId)}/config`, {
      method: 'PATCH',
      body: input,
    });
  },

  testConnection(
    workspaceId: string,
    input: TestAiConnectionInput,
  ): Promise<AiConnectionTestResultDto> {
    return apiRequest<AiConnectionTestResultDto>(`${base(workspaceId)}/config/test-connection`, {
      method: 'POST',
      body: input,
    });
  },

  getUsage(
    workspaceId: string,
    month?: string,
    signal?: AbortSignal,
  ): Promise<MonthlyAiUsageSummaryDto> {
    const query = month ? `?month=${encodeURIComponent(month)}` : '';
    return apiRequest<MonthlyAiUsageSummaryDto>(`${base(workspaceId)}/usage${query}`, { signal });
  },
};
