import type {
  CreateWorkspaceInput,
  LanguageCode,
  SessionStateDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import { apiRequest, apiRequestVoid, resolveApiUrl } from '@/lib/api-client';

export const authApi = {
  getGoogleStartUrl(locale: LanguageCode): string {
    return resolveApiUrl(`/api/v1/auth/google/start?lang=${encodeURIComponent(locale)}`);
  },

  startGoogleSignIn(locale: LanguageCode): void {
    window.location.assign(authApi.getGoogleStartUrl(locale));
  },

  getSession(signal?: AbortSignal): Promise<SessionStateDto> {
    return apiRequest<SessionStateDto>('/api/v1/auth/me', { method: 'GET', signal });
  },

  logout(): Promise<void> {
    return apiRequestVoid('/api/v1/auth/logout', { method: 'POST' });
  },

  createWorkspace(input: CreateWorkspaceInput): Promise<WorkspaceSummaryDto> {
    return apiRequest<WorkspaceSummaryDto>('/api/v1/workspaces', {
      method: 'POST',
      body: input,
    });
  },

  switchWorkspace(workspaceId: string): Promise<SessionStateDto> {
    return apiRequest<SessionStateDto>(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/switch`,
      {
        method: 'POST',
      },
    );
  },
};
