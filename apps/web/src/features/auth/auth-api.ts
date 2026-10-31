import type {
  CreateWorkspaceInput,
  ForgotPasswordInput,
  ForgotPasswordResponseDto,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  ResetPasswordResponseDto,
  SessionStateDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import { apiRequest, apiRequestVoid } from '@/lib/api-client';

export const authApi = {
  getSession(signal?: AbortSignal): Promise<SessionStateDto> {
    return apiRequest<SessionStateDto>('/api/v1/auth/me', { method: 'GET', signal });
  },

  register(input: RegisterInput): Promise<SessionStateDto> {
    return apiRequest<SessionStateDto>('/api/v1/auth/register', {
      method: 'POST',
      body: input,
    });
  },

  login(input: LoginInput): Promise<SessionStateDto> {
    return apiRequest<SessionStateDto>('/api/v1/auth/login', {
      method: 'POST',
      body: input,
    });
  },

  logout(): Promise<void> {
    return apiRequestVoid('/api/v1/auth/logout', { method: 'POST' });
  },

  forgotPassword(input: ForgotPasswordInput): Promise<ForgotPasswordResponseDto> {
    return apiRequest<ForgotPasswordResponseDto>('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: input,
    });
  },

  resetPassword(input: ResetPasswordInput): Promise<ResetPasswordResponseDto> {
    return apiRequest<ResetPasswordResponseDto>('/api/v1/auth/reset-password', {
      method: 'POST',
      body: input,
    });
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
