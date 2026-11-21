import type { CopilotPortalSessionDto, ExternalSystemDto } from '@repix/contracts';
import { apiRequest } from '@/lib/api-client';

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
};
