import type {
  BusinessProfileDto,
  OnboardingStatusDto,
  UpdateBusinessProfileInput,
  UpdateWorkingHoursInput,
  WorkspaceOverviewAnalyticsDto,
} from '@repix/contracts';
import { apiRequest } from '@/lib/api-client';

const base = (workspaceId: string): string =>
  `/api/v1/workspaces/${encodeURIComponent(workspaceId)}`;

export const businessApi = {
  getProfile(workspaceId: string, signal?: AbortSignal): Promise<BusinessProfileDto> {
    return apiRequest<BusinessProfileDto>(`${base(workspaceId)}/business-profile`, {
      method: 'GET',
      signal,
    });
  },

  updateProfile(
    workspaceId: string,
    input: UpdateBusinessProfileInput,
  ): Promise<BusinessProfileDto> {
    return apiRequest<BusinessProfileDto>(`${base(workspaceId)}/business-profile`, {
      method: 'PUT',
      body: input,
    });
  },

  updateHours(workspaceId: string, input: UpdateWorkingHoursInput): Promise<BusinessProfileDto> {
    return apiRequest<BusinessProfileDto>(`${base(workspaceId)}/business-profile/hours`, {
      method: 'PUT',
      body: input,
    });
  },

  getOnboardingStatus(workspaceId: string, signal?: AbortSignal): Promise<OnboardingStatusDto> {
    return apiRequest<OnboardingStatusDto>(`${base(workspaceId)}/onboarding-status`, {
      method: 'GET',
      signal,
    });
  },

  getOverviewAnalytics(
    workspaceId: string,
    days: 7 | 30 = 7,
    signal?: AbortSignal,
  ): Promise<WorkspaceOverviewAnalyticsDto> {
    return apiRequest<WorkspaceOverviewAnalyticsDto>(
      `${base(workspaceId)}/overview-analytics?days=${String(days)}`,
      { method: 'GET', signal },
    );
  },
};
