import type {
  PlatformAdminWorkspaceDto,
  PlatformAdminWorkspaceListResponseDto,
  UpdateTenantSubscriptionInput,
} from '@repix/contracts';
import { apiRequest } from '@/lib/api-client';

export const platformAdminApi = {
  listWorkspaces(
    query?: string,
    signal?: AbortSignal,
  ): Promise<PlatformAdminWorkspaceListResponseDto> {
    const trimmed = query?.trim() ?? '';
    const qs = trimmed.length > 0 ? `?q=${encodeURIComponent(trimmed)}` : '';
    return apiRequest<PlatformAdminWorkspaceListResponseDto>(
      `/api/v1/platform-admin/workspaces${qs}`,
      {
        method: 'GET',
        ...(signal ? { signal } : {}),
      },
    );
  },

  updateSubscription(
    workspaceId: string,
    input: UpdateTenantSubscriptionInput,
  ): Promise<PlatformAdminWorkspaceDto> {
    return apiRequest<PlatformAdminWorkspaceDto>(
      `/api/v1/platform-admin/workspaces/${workspaceId}/subscription`,
      {
        method: 'PATCH',
        body: input,
      },
    );
  },
};
