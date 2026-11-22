/** Environment tier for a connected external system (`015-action-catalog-egress`). */
export const ExternalSystemEnvironment = {
  Staging: 'staging',
  Production: 'production',
} as const;
export type ExternalSystemEnvironment =
  (typeof ExternalSystemEnvironment)[keyof typeof ExternalSystemEnvironment];

/** Progressive 3-level execution mode (`ADR-0004`). */
export const ExecutionMode = {
  BrowserProxy: 'browser_proxy',
  UserTokenPassthrough: 'user_token_passthrough',
  ServerActAs: 'server_act_as',
} as const;
export type ExecutionMode = (typeof ExecutionMode)[keyof typeof ExecutionMode];

export const ExternalSystemStatus = {
  Active: 'active',
  Disabled: 'disabled',
} as const;
export type ExternalSystemStatus = (typeof ExternalSystemStatus)[keyof typeof ExternalSystemStatus];

export const ActionHttpMethod = {
  Get: 'GET',
  Post: 'POST',
  Put: 'PUT',
  Patch: 'PATCH',
  Delete: 'DELETE',
} as const;
export type ActionHttpMethod = (typeof ActionHttpMethod)[keyof typeof ActionHttpMethod];

/** Tiered human-in-the-loop safety classification (`015`, `016`). */
export const ActionRiskTier = {
  Tier0Read: 'tier_0_read',
  Tier1WriteLow: 'tier_1_write_low',
  Tier2WriteHigh: 'tier_2_write_high',
  Tier3Blocked: 'tier_3_blocked',
} as const;
export type ActionRiskTier = (typeof ActionRiskTier)[keyof typeof ActionRiskTier];

export const EXTERNAL_SYSTEM_LIMIT = 20;
export const ACTION_DEFINITION_LIMIT_PER_SYSTEM = 100;
export const OPENAPI_MAX_BYTES = 2 * 1024 * 1024;
export const SAFE_EGRESS_MAX_RESPONSE_BYTES = 1024 * 1024;
export const SAFE_EGRESS_DEFAULT_TIMEOUT_MS = 15_000;
export const REPIX_HMAC_REPLAY_WINDOW_SECONDS = 300;

export interface RequestFieldMappingDto {
  field: string;
  location: 'path' | 'query' | 'header' | 'body';
  targetKey?: string;
}

export interface ServerBoundParamDto {
  paramName: string;
  source: 'user.sub' | 'user.email' | 'user.attributes';
  attributeKey?: string;
  targetLocation: 'path' | 'query' | 'header' | 'body';
}

export interface LookupBindingDto {
  paramName: string;
  lookupActionSlug: string;
  displayField: string;
  valueField: string;
}

export interface ExternalSystemDto {
  id: string;
  name: string;
  environment: ExternalSystemEnvironment;
  executionMode: ExecutionMode;
  baseUrl: string;
  allowedDomains: string[];
  identityEndpoint: string | null;
  handshakeEndpoint: string | null;
  publicKey: string;
  hasServiceApiKey: boolean;
  hasJwtSigningSecret: boolean;
  hasSigningSecret: boolean;
  status: ExternalSystemStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** Returned ONLY once on creation or explicit secret rotation. */
export interface ExternalSystemGeneratedSecretsDto {
  serviceApiKey?: string;
  jwtSigningSecret?: string;
  signingSecret?: string;
}

export interface ExternalSystemWithSecretsDto {
  system: ExternalSystemDto;
  generatedSecrets: ExternalSystemGeneratedSecretsDto;
}

export interface CreateExternalSystemInput {
  name: string;
  environment: ExternalSystemEnvironment;
  executionMode: ExecutionMode;
  baseUrl: string;
  allowedDomains?: string[];
  identityEndpoint?: string | null;
  handshakeEndpoint?: string | null;
}

export interface UpdateExternalSystemInput {
  name?: string;
  executionMode?: ExecutionMode;
  baseUrl?: string;
  allowedDomains?: string[];
  identityEndpoint?: string | null;
  handshakeEndpoint?: string | null;
  status?: ExternalSystemStatus;
  expectedVersion: number;
}

export interface RotateExternalSystemSecretsInput {
  rotateServiceApiKey?: boolean;
  rotateJwtSigningSecret?: boolean;
  rotateSigningSecret?: boolean;
  expectedVersion: number;
}

export interface TestSystemHandshakeResultDto {
  ok: boolean;
  executionMode: ExecutionMode;
  targetUrl: string;
  httpStatus: number | null;
  latencyMs: number;
  errorCode: string | null;
  message: string;
}

export interface ActionDefinitionDto {
  id: string;
  systemId: string;
  slug: string;
  displayNameAr: string;
  displayNameEn: string;
  description: string;
  httpMethod: ActionHttpMethod;
  pathTemplate: string;
  inputSchemaJson: Record<string, unknown>;
  requestMappingJson: RequestFieldMappingDto[] | null;
  responseRootPath: string | null;
  errorMessagePath: string | null;
  serverBoundParamsJson: ServerBoundParamDto[] | null;
  lookupBindingsJson: LookupBindingDto[] | null;
  outputAllowlist: string[];
  riskTier: ActionRiskTier;
  requiredRoles: string[];
  requiredPermissions: string[];
  isEnabled: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateActionDefinitionInput {
  slug: string;
  displayNameAr: string;
  displayNameEn: string;
  description: string;
  httpMethod: ActionHttpMethod;
  pathTemplate: string;
  inputSchemaJson: Record<string, unknown>;
  requestMappingJson?: RequestFieldMappingDto[] | null;
  responseRootPath?: string | null;
  errorMessagePath?: string | null;
  serverBoundParamsJson?: ServerBoundParamDto[] | null;
  lookupBindingsJson?: LookupBindingDto[] | null;
  outputAllowlist?: string[];
  riskTier?: ActionRiskTier;
  requiredRoles?: string[];
  requiredPermissions?: string[];
  isEnabled?: boolean;
}

export interface UpdateActionDefinitionInput {
  displayNameAr?: string;
  displayNameEn?: string;
  description?: string;
  httpMethod?: ActionHttpMethod;
  pathTemplate?: string;
  inputSchemaJson?: Record<string, unknown>;
  requestMappingJson?: RequestFieldMappingDto[] | null;
  responseRootPath?: string | null;
  errorMessagePath?: string | null;
  serverBoundParamsJson?: ServerBoundParamDto[] | null;
  lookupBindingsJson?: LookupBindingDto[] | null;
  outputAllowlist?: string[];
  riskTier?: ActionRiskTier;
  requiredRoles?: string[];
  requiredPermissions?: string[];
  isEnabled?: boolean;
  expectedVersion: number;
}

export interface ImportOpenApiInput {
  /** Raw OpenAPI 3.0 or 3.1 JSON or YAML text (max 2 MB). */
  specContent: string;
}

export interface ImportOpenApiResultDto {
  importedCount: number;
  skippedCount: number;
  actions: ActionDefinitionDto[];
}

export interface BulkToggleActionsInput {
  isEnabled: boolean;
  /** Optional subset of action IDs to update. If omitted, `tierFilter` applies. */
  actionIds?: string[];
  /** Optional risk tier filter (e.g. enable all `tier_0_read` actions in one click). */
  tierFilter?: ActionRiskTier;
}

export interface BulkToggleActionsResultDto {
  updatedCount: number;
}

export interface ActionExecutionAuditItemDto {
  id: string;
  actionSlug: string;
  actionDisplayNameAr: string;
  actionDisplayNameEn: string;
  riskTier: ActionRiskTier;
  requestedByExternalUserId: string;
  status: string;
  httpStatus: number | null;
  durationMs: number | null;
  errorMessage: string | null;
  createdAt: string;
  executedAt: string | null;
}

export interface SystemAuditTopActionDto {
  actionSlug: string;
  displayNameAr: string;
  displayNameEn: string;
  count: number;
}

export interface SystemAuditSummaryDto {
  totalExecutions: number;
  completedCount: number;
  failedCount: number;
  awaitingApprovalCount: number;
  avgDurationMs: number | null;
  topActions: SystemAuditTopActionDto[];
  recentExecutions: ActionExecutionAuditItemDto[];
}

export interface DryRunActionInput {
  sampleParams: Record<string, unknown>;
  actorRoles?: string[];
  actorPermissions?: string[];
  sampleResponse?: unknown;
}

export interface DryRunActionResultDto {
  method: ActionHttpMethod;
  resolvedPath: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
  policyOutcome: string;
  policyReason: string;
  approverRoles: string[];
  redactedOutput: unknown;
}

/** Supported discovery input sources (`041-smart-action-discovery`). */
export const ActionDiscoverySource = {
  Curl: 'curl',
  SpecText: 'spec_text',
  SwaggerUrl: 'swagger_url',
  Har: 'har',
} as const;
export type ActionDiscoverySource =
  (typeof ActionDiscoverySource)[keyof typeof ActionDiscoverySource];

export const ActionDiscoveryOperation = {
  New: 'new',
  Update: 'update',
} as const;
export type ActionDiscoveryOperation =
  (typeof ActionDiscoveryOperation)[keyof typeof ActionDiscoveryOperation];

export interface DiscoveredActionDraftDto {
  slug: string;
  displayNameAr: string;
  displayNameEn: string;
  description: string;
  httpMethod: ActionHttpMethod;
  pathTemplate: string;
  inputSchemaJson: Record<string, unknown>;
  requestMappingJson: RequestFieldMappingDto[];
  riskTier: ActionRiskTier;
  operation: ActionDiscoveryOperation;
  isNoisy: boolean;
  noiseReason: string | null;
  sanitizedHeadersCount: number;
}

export interface PreviewActionDiscoveryInput {
  source: ActionDiscoverySource;
  /** Raw cURL command, OpenAPI JSON/YAML, Postman JSON, or Chrome HAR JSON. */
  content?: string;
  /** Direct or base Swagger/OpenAPI URL (used when `source === 'swagger_url'`). */
  specUrl?: string;
  /** Optional ephemeral Authorization header for protected Swagger URLs — NEVER stored or logged. */
  authHeader?: string;
}

export interface PreviewActionDiscoveryResultDto {
  detectedFormat: 'curl' | 'openapi' | 'postman' | 'har';
  resolvedSpecUrl: string | null;
  totalParsed: number;
  noisyCount: number;
  sanitizedHeadersCount: number;
  drafts: DiscoveredActionDraftDto[];
}

export interface EnrichDiscoveredActionItemInput {
  slug: string;
  httpMethod: ActionHttpMethod;
  pathTemplate: string;
  description: string;
  inputSchemaJson: Record<string, unknown>;
}

export interface EnrichDiscoveredActionsInput {
  actions: EnrichDiscoveredActionItemInput[];
}

export interface EnrichedActionMetadataDto {
  slug: string;
  displayNameAr: string;
  displayNameEn: string;
  description: string;
}

export interface EnrichDiscoveredActionsResultDto {
  enrichedCount: number;
  items: EnrichedActionMetadataDto[];
}

export interface CommitDiscoveredActionItemInput {
  slug: string;
  displayNameAr: string;
  displayNameEn: string;
  description: string;
  httpMethod: ActionHttpMethod;
  pathTemplate: string;
  inputSchemaJson: Record<string, unknown>;
  requestMappingJson: RequestFieldMappingDto[];
  riskTier: ActionRiskTier;
}

export interface CommitDiscoveredActionsInput {
  actions: CommitDiscoveredActionItemInput[];
}

export interface CommitDiscoveredActionsResultDto {
  createdCount: number;
  updatedCount: number;
  actions: ActionDefinitionDto[];
}
