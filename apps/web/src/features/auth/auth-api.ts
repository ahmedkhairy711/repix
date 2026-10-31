import type {
  CreateWorkspaceInput,
  LanguageCode,
  SessionStateDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import { apiRequest, apiRequestVoid, resolveApiUrl } from '@/lib/api-client';

export const authApi = {
  getGoogleStartUrl(locale: LanguageCode, returnTo?: string): string {
    const params = new URLSearchParams({ lang: locale });
    if (returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//')) {
      params.set('returnTo', returnTo);
    }
    return resolveApiUrl(`/api/v1/auth/google/start?${params.toString()}`);
  },

  startGoogleSignIn(locale: LanguageCode, returnTo?: string): void {
    window.location.assign(authApi.getGoogleStartUrl(locale, returnTo));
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
