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
  Unauthenticated: 'UNAUTHENTICATED',
  CsrfHeaderMissing: 'CSRF_HEADER_MISSING',
  TenantAccessDenied: 'TENANT_ACCESS_DENIED',
  WorkspaceSlugTaken: 'WORKSPACE_SLUG_TAKEN',
  RateLimited: 'RATE_LIMITED',
  InternalError: 'INTERNAL_ERROR',
} as const;
export type AuthErrorCode = (typeof AuthErrorCode)[keyof typeof AuthErrorCode];

/** Redirect query error codes appended to `/login?error=...` during Google OAuth callbacks (`002`). */
export const OAuthLoginErrorCode = {
  Cancelled: 'oauth_cancelled',
  Failed: 'oauth_failed',
  UnverifiedEmail: 'unverified_email',
  AccountDisabled: 'account_disabled',
  NotConfigured: 'oauth_not_configured',
} as const;
export type OAuthLoginErrorCode = (typeof OAuthLoginErrorCode)[keyof typeof OAuthLoginErrorCode];

export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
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

export interface WorkspaceListResponseDto {
  items: WorkspaceSummaryDto[];
}
