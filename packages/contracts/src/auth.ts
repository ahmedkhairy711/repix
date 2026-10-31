import type { TenantRole } from './enums.js';

/** Supported interface and workspace default languages (`F01`). */
export const LanguageCode = {
  Arabic: 'ar',
  English: 'en',
} as const;
export type LanguageCode = (typeof LanguageCode)[keyof typeof LanguageCode];

/** Machine-readable error codes returned by `/api/v1/auth/*` and `/api/v1/workspaces/*`. */
export const AuthErrorCode = {
  ValidationError: 'VALIDATION_ERROR',
  InvalidCredentials: 'INVALID_CREDENTIALS',
  Unauthenticated: 'UNAUTHENTICATED',
  CsrfHeaderMissing: 'CSRF_HEADER_MISSING',
  TenantAccessDenied: 'TENANT_ACCESS_DENIED',
  WorkspaceSlugTaken: 'WORKSPACE_SLUG_TAKEN',
  EmailAlreadyRegistered: 'EMAIL_ALREADY_REGISTERED',
  ResetTokenInvalid: 'RESET_TOKEN_INVALID',
  RateLimited: 'RATE_LIMITED',
  InternalError: 'INTERNAL_ERROR',
} as const;
export type AuthErrorCode = (typeof AuthErrorCode)[keyof typeof AuthErrorCode];

export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string;
  preferredLanguage: LanguageCode;
}

export interface WorkspaceSummaryDto {
  id: string;
  name: string;
  slug: string;
  defaultLanguage: LanguageCode;
  timezone: string;
  role: TenantRole;
}

export interface SessionStateDto {
  user: AuthUserDto;
  activeWorkspace: WorkspaceSummaryDto | null;
  workspaces: WorkspaceSummaryDto[];
}

export interface CreateWorkspaceInput {
  name: string;
  slug?: string;
  defaultLanguage?: LanguageCode;
  timezone?: string;
}

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  preferredLanguage?: LanguageCode;
  workspace?: CreateWorkspaceInput;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ForgotPasswordResponseDto {
  accepted: true;
}

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
}

export interface ResetPasswordResponseDto {
  reset: true;
}

export interface WorkspaceListResponseDto {
  items: WorkspaceSummaryDto[];
}
