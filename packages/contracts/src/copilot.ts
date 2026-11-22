import type { ActionHttpMethod, ActionRiskTier, ExecutionMode } from './actions.js';
import type { ApprovalRequestDto } from './policy.js';

export const CopilotRunStatus = {
  Running: 'running',
  NeedsClarification: 'needs_clarification',
  AwaitingLocalFetch: 'awaiting_local_fetch',
  AwaitingConfirmation: 'awaiting_confirmation',
  AwaitingApproval: 'awaiting_approval',
  Completed: 'completed',
  Failed: 'failed',
  Cancelled: 'cancelled',
} as const;
export type CopilotRunStatus = (typeof CopilotRunStatus)[keyof typeof CopilotRunStatus];

export interface CopilotPageFieldOptionDto {
  value: string;
  label: string;
}

export interface CopilotPageFieldDto {
  /** Stable key used to target this visible non-sensitive field during safe form fill. */
  fieldKey: string;
  label: string;
  name?: string;
  id?: string;
  tag: 'input' | 'textarea' | 'select';
  inputType?: string;
  placeholder?: string;
  required?: boolean;
  currentValue?: string;
  options?: CopilotPageFieldOptionDto[];
}

export interface CopilotPageSnapshotDto {
  title?: string;
  headings?: string[];
  /** Bounded sanitized visible text excerpt (never includes password/secret fields). */
  visibleTextExcerpt?: string;
  /** Visible non-sensitive form fields detected on the current host page. */
  fields?: CopilotPageFieldDto[];
  capturedAt?: string;
}

export interface CopilotFormFillItemDto {
  fieldKey: string;
  label: string;
  value: string;
}

export interface CopilotFormFillProposalDto {
  proposalId: string;
  summary: string;
  fields: CopilotFormFillItemDto[];
}

export interface CopilotPageContextDto {
  route?: string;
  activeEntity?: {
    type?: string;
    id?: string;
    label?: string;
    metadata?: Record<string, unknown>;
  } | null;
  /** Optional sanitized live DOM snapshot captured when the user enables page reading. */
  pageSnapshot?: CopilotPageSnapshotDto;
}

/** Used in Level 1 (`browser_proxy`) when no signed backend Host JWT exists. */
export interface CopilotBrowserActorContextDto {
  externalUserId?: string;
  name?: string;
  email?: string;
  roles?: string[];
  permissions?: string[];
  attributes?: Record<string, unknown>;
}

export interface StartCopilotRunInput {
  publicKey: string;
  prompt: string;
  sessionId?: string;
  locale?: 'ar' | 'en';
  pageContext?: CopilotPageContextDto;
  /** Host JWT (Level 3) or ephemeral CRM Bearer Token (Level 2). */
  identityToken?: string;
  /** Optional browser-supplied actor context (Level 1 `browser_proxy` only). */
  browserActorContext?: CopilotBrowserActorContextDto;
}

export interface ConfirmActionExecutionInput {
  publicKey: string;
  confirmationToken: string;
  /** Optional user-edited parameters from the Action Preview Card (re-evaluated by PolicyEngine!). */
  editedParams?: Record<string, unknown>;
  identityToken?: string;
  browserActorContext?: CopilotBrowserActorContextDto;
}

export interface SubmitLocalFetchResultInput {
  publicKey: string;
  ok: boolean;
  httpStatus: number | null;
  redactedData: unknown;
  errorMessage?: string | null;
  identityToken?: string;
  browserActorContext?: CopilotBrowserActorContextDto;
}

export interface WidgetApprovalsAuthInput {
  publicKey: string;
  identityToken?: string;
  browserActorContext?: CopilotBrowserActorContextDto;
}

export interface WidgetDecideApprovalInput extends WidgetApprovalsAuthInput {
  decision: 'approve' | 'reject';
  reason?: string;
}

export interface CopilotLocalFetchEventPayload {
  executionId: string;
  idempotencyKey: string;
  method: ActionHttpMethod;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
  responseRootPath: string | null;
  outputAllowlist: string[];
  instructionSignature: string;
  expiresAt: string;
}

export interface CopilotActionProposalDto {
  executionId: string;
  actionSlug: string;
  displayNameAr: string;
  displayNameEn: string;
  riskTier: ActionRiskTier;
  previewParams: Record<string, unknown>;
  /** JSON Schema for editable preview parameters (server-bound params stripped). */
  previewSchema?: Record<string, unknown>;
  confirmationToken: string;
  expiresAt: string;
}

export interface CopilotClarificationOptionDto {
  /** Concise button label shown to the user (e.g., "مهمة مبيعات", "عميل: أحمد (#15)"). */
  label: string;
  /** Follow-up prompt submitted automatically when the user clicks this option. */
  prompt: string;
}

export type CopilotSseEvent =
  | { event: 'run.started'; data: { runId: string; sessionId: string } }
  | {
      event: 'step.lookup';
      data: { actionSlug: string; displayName: string; state: 'running' | 'done' };
    }
  | { event: 'step.local_fetch'; data: CopilotLocalFetchEventPayload }
  | {
      event: 'run.clarification';
      data: { runId: string; message: string; options?: CopilotClarificationOptionDto[] };
    }
  | { event: 'run.action_proposed'; data: CopilotActionProposalDto }
  | { event: 'run.form_fill_proposed'; data: CopilotFormFillProposalDto }
  | { event: 'run.approval_pending'; data: ApprovalRequestDto }
  | { event: 'run.message_delta'; data: { delta: string } }
  | {
      event: 'run.completed';
      data: {
        runId: string;
        status: CopilotRunStatus;
        message: string;
        actionSlug?: string;
        resultData?: unknown;
      };
    }
  | { event: 'run.error'; data: { code: string; message: string } };

/** Typed postMessage RPC contract between Host CRM Loader and Isolated Widget Iframe (`ADR-0004`). */
export type HostToWidgetMessage =
  | {
      type: 'REPIX_INIT';
      publicKey: string;
      locale: 'ar' | 'en';
      apiBaseUrl: string;
      accentColor?: string;
      position?: 'bottom-start' | 'bottom-end';
      theme?: 'light' | 'dark';
    }
  | { type: 'REPIX_CONTEXT_UPDATE'; context: CopilotPageContextDto }
  | {
      type: 'REPIX_TOKEN_RESPONSE';
      requestId: string;
      token: string | null;
      browserActorContext?: CopilotBrowserActorContextDto;
    }
  | {
      type: 'REPIX_LOCAL_FETCH_RESULT';
      executionId: string;
      ok: boolean;
      httpStatus: number | null;
      redactedData: unknown;
      errorMessage?: string | null;
    }
  | { type: 'REPIX_THEME_UPDATE'; theme: 'light' | 'dark' }
  | { type: 'REPIX_TOGGLE_OPEN'; open: boolean }
  | { type: 'REPIX_PAGE_SNAPSHOT_RESPONSE'; requestId: string; snapshot: CopilotPageSnapshotDto }
  | {
      type: 'REPIX_FORM_FILL_RESULT';
      requestId: string;
      filledCount: number;
      skippedFields: string[];
      errorMessage?: string;
    };

export type WidgetToHostMessage =
  | { type: 'REPIX_READY' }
  | { type: 'REPIX_TOKEN_REQUEST'; requestId: string }
  | { type: 'REPIX_LOCAL_FETCH_REQUEST'; instruction: CopilotLocalFetchEventPayload }
  | {
      type: 'REPIX_ACTION_COMPLETED';
      actionSlug: string;
      executionId: string;
      status: 'completed' | 'failed';
      resultData?: unknown;
    }
  | { type: 'REPIX_NAVIGATE'; path: string }
  | { type: 'REPIX_THEME_CHANGED'; theme: 'light' | 'dark' }
  | { type: 'REPIX_RESIZE_STATE'; open: boolean }
  | { type: 'REPIX_PAGE_SNAPSHOT_REQUEST'; requestId: string }
  | { type: 'REPIX_FORM_FILL_REQUEST'; requestId: string; fields: CopilotFormFillItemDto[] };

/** Session bootstrap returned by Repix backend for the Standalone Assistant Portal (`/app/assistant`). */
export interface CopilotPortalSessionDto {
  systemId: string;
  systemName: string;
  publicKey: string;
  executionMode: ExecutionMode;
  /** True when the portal can execute directly without running inside the host CRM browser. */
  portalReady: boolean;
  /** Short-lived signed HS256 Host JWT minted server-side for `server_act_as` systems. */
  identityToken: string | null;
  /** True for `user_token_passthrough` when the user must supply their personal CRM token in memory. */
  requiresUserToken: boolean;
  /** ISO expiration timestamp when `identityToken` is present. */
  expiresAt: string | null;
}

export interface WorkspaceKnowledgeChatTurnDto {
  role: 'user' | 'assistant';
  content: string;
}

export interface WorkspaceKnowledgeChatInput {
  message: string;
  threadId?: string;
  locale?: 'ar' | 'en';
  history?: WorkspaceKnowledgeChatTurnDto[];
}

export interface WorkspaceKnowledgeCitationDto {
  id: string;
  title: string;
  type: 'service' | 'faq' | 'policy' | 'branch' | 'closure' | 'profile';
}

export interface WorkspaceKnowledgeActionLinkDto {
  label: string;
  to: string;
  variant?: 'primary' | 'outline';
}

export interface WorkspaceKnowledgeChatResponseDto {
  threadId?: string;
  reply: string;
  citations: WorkspaceKnowledgeCitationDto[];
  actions?: WorkspaceKnowledgeActionLinkDto[];
  grounded: boolean;
  provider: string | null;
  model: string | null;
}

export interface AssistantThreadSummaryDto {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssistantThreadMessageDto {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: WorkspaceKnowledgeCitationDto[];
  actions: WorkspaceKnowledgeActionLinkDto[];
  grounded: boolean | null;
  createdAt: string;
}

export interface AssistantThreadDetailDto {
  thread: AssistantThreadSummaryDto;
  messages: AssistantThreadMessageDto[];
}

export type KnowledgeChatStreamEvent =
  | { event: 'thread.ready'; data: { threadId: string; title: string } }
  | { event: 'message.delta'; data: { delta: string } }
  | { event: 'message.completed'; data: WorkspaceKnowledgeChatResponseDto }
  | { event: 'message.error'; data: { code: string; message: string } };
