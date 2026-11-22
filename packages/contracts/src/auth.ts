import type {
  PlanTier,
  WorkspaceAccessState,
  WorkspaceEntitlementsDto,
  WorkspaceStatus,
} from './entitlements.js';
import type { TenantRole } from './enums.js';

/** Supported interface and workspace default languages (`F01`). */
export const LanguageCode = {
  Arabic: 'ar',
  English: 'en',
} as const;
export type LanguageCode = (typeof LanguageCode)[keyof typeof LanguageCode];

/** Machine-readable error codes returned by `/api/v1/auth/*`, `/api/v1/workspaces/*`, and `/api/v1/invitations/*`. */
export const AuthErrorCode = {
  ValidationError: 'VALIDATION_ERROR',
  Unauthenticated: 'UNAUTHENTICATED',
  CsrfHeaderMissing: 'CSRF_HEADER_MISSING',
  TenantAccessDenied: 'TENANT_ACCESS_DENIED',
  WorkspaceSuspended: 'WORKSPACE_SUSPENDED',
  TrialExpired: 'TRIAL_EXPIRED',
  MemberLimitReached: 'MEMBER_LIMIT_REACHED',
  PlatformAdminRequired: 'PLATFORM_ADMIN_REQUIRED',
  InsufficientRole: 'INSUFFICIENT_ROLE',
  WorkspaceSlugTaken: 'WORKSPACE_SLUG_TAKEN',
  MemberAlreadyActive: 'MEMBER_ALREADY_ACTIVE',
  LastWorkspaceOwner: 'LAST_WORKSPACE_OWNER',
  MemberNotFound: 'MEMBER_NOT_FOUND',
  InvitationNotFound: 'INVITATION_NOT_FOUND',
  InvitationExpiredOrInactive: 'INVITATION_EXPIRED_OR_INACTIVE',
  InvitationEmailMismatch: 'INVITATION_EMAIL_MISMATCH',
  BusinessProfileVersionConflict: 'BUSINESS_PROFILE_VERSION_CONFLICT',
  ChannelNotFound: 'CHANNEL_NOT_FOUND',
  ChannelAccountAlreadyLinked: 'CHANNEL_ACCOUNT_ALREADY_LINKED',
  WebhookProviderNotFound: 'WEBHOOK_PROVIDER_NOT_FOUND',
  WebhookSignatureInvalid: 'WEBHOOK_SIGNATURE_INVALID',
  WebhookSubscriptionRejected: 'WEBHOOK_SUBSCRIPTION_REJECTED',
  WebhookEventNotFound: 'WEBHOOK_EVENT_NOT_FOUND',
  WebhookEventNotReplayable: 'WEBHOOK_EVENT_NOT_REPLAYABLE',
  ConversationNotFound: 'CONVERSATION_NOT_FOUND',
  ConversationVersionConflict: 'CONVERSATION_VERSION_CONFLICT',
  ReplyWindowClosed: 'REPLY_WINDOW_CLOSED',
  ChannelUnavailable: 'CHANNEL_UNAVAILABLE',
  MessageNotRetryable: 'MESSAGE_NOT_RETRYABLE',
  AttachmentNotFound: 'ATTACHMENT_NOT_FOUND',
  MediaUnavailable: 'MEDIA_UNAVAILABLE',
  LeadNotFound: 'LEAD_NOT_FOUND',
  LeadVersionConflict: 'LEAD_VERSION_CONFLICT',
  KnowledgeEntryNotFound: 'KNOWLEDGE_ENTRY_NOT_FOUND',
  KnowledgeVersionConflict: 'KNOWLEDGE_VERSION_CONFLICT',
  KnowledgeInvalidTransition: 'KNOWLEDGE_INVALID_TRANSITION',
  KnowledgeEntryArchived: 'KNOWLEDGE_ENTRY_ARCHIVED',
  KnowledgeLimitReached: 'KNOWLEDGE_LIMIT_REACHED',
  KnowledgeBranchInvalid: 'KNOWLEDGE_BRANCH_INVALID',
  AiConfigVersionConflict: 'AI_CONFIG_VERSION_CONFLICT',
  AiModelProviderMismatch: 'AI_MODEL_PROVIDER_MISMATCH',
  AiApiKeyRequired: 'AI_API_KEY_REQUIRED',
  AiQuotaExceeded: 'AI_QUOTA_EXCEEDED',
  AiProviderNotConfigured: 'AI_PROVIDER_NOT_CONFIGURED',
  ExternalSystemNotFound: 'EXTERNAL_SYSTEM_NOT_FOUND',
  ExternalSystemVersionConflict: 'EXTERNAL_SYSTEM_VERSION_CONFLICT',
  ExternalSystemUrlBlocked: 'EXTERNAL_SYSTEM_URL_BLOCKED',
  ExternalSystemLimitReached: 'EXTERNAL_SYSTEM_LIMIT_REACHED',
  ActionDefinitionNotFound: 'ACTION_DEFINITION_NOT_FOUND',
  ActionDefinitionSlugTaken: 'ACTION_DEFINITION_SLUG_TAKEN',
  ActionDefinitionVersionConflict: 'ACTION_DEFINITION_VERSION_CONFLICT',
  ActionDefinitionLimitReached: 'ACTION_DEFINITION_LIMIT_REACHED',
  OpenApiImportInvalid: 'OPENAPI_IMPORT_INVALID',
  PolicyRuleNotFound: 'POLICY_RULE_NOT_FOUND',
  ApprovalRequestNotFound: 'APPROVAL_REQUEST_NOT_FOUND',
  ApprovalAlreadyDecided: 'APPROVAL_ALREADY_DECIDED',
  ApprovalExpired: 'APPROVAL_EXPIRED',
  ApprovalSelfDecisionForbidden: 'APPROVAL_SELF_DECISION_FORBIDDEN',
  ApprovalRoleInsufficient: 'APPROVAL_ROLE_INSUFFICIENT',
  ConfirmationTokenInvalid: 'CONFIRMATION_TOKEN_INVALID',
  ConfirmationPayloadMismatch: 'CONFIRMATION_PAYLOAD_MISMATCH',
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
  status?: WorkspaceStatus;
  planTier?: PlanTier;
  trialEndsAt?: string | null;
  statusReason?: string | null;
  accessState?: WorkspaceAccessState;
  daysRemaining?: number | null;
  entitlements?: WorkspaceEntitlementsDto;
}

export interface SessionStateDto {
  user: AuthUserDto;
  activeWorkspace: WorkspaceSummaryDto | null;
  workspaces: WorkspaceSummaryDto[];
  isPlatformAdmin?: boolean;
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
