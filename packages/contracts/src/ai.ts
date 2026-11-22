/** Supported AI provider identifiers (`014-ai-provider-core`, `039-hybrid-solver-and-open-source-ai`, `ADR-0003`). */
export const AiProviderId = {
  Gemini: 'gemini',
  OpenAi: 'openai',
  Anthropic: 'anthropic',
  OpenAiCompatible: 'openai_compatible',
} as const;
export type AiProviderId = (typeof AiProviderId)[keyof typeof AiProviderId];

/** Workspace AI billing/credential mode (`014-ai-provider-core`). */
export const AiConfigMode = {
  Managed: 'managed',
  ByoKey: 'byo_key',
} as const;
export type AiConfigMode = (typeof AiConfigMode)[keyof typeof AiConfigMode];

/** Feature source recorded on every AI usage telemetry event. */
export const AiFeatureSource = {
  Copilot: 'copilot',
  Messaging: 'messaging',
  ConnectionTest: 'connection_test',
  Eval: 'eval',
} as const;
export type AiFeatureSource = (typeof AiFeatureSource)[keyof typeof AiFeatureSource];

/** Normalized outcome of an AI execution or connection test. */
export const AiUsageOutcome = {
  Success: 'success',
  AuthError: 'auth_error',
  RateLimited: 'rate_limited',
  QuotaExceeded: 'quota_exceeded',
  Timeout: 'timeout',
  InvalidRequest: 'invalid_request',
  ProviderNotConfigured: 'provider_not_configured',
  ProviderError: 'provider_error',
} as const;
export type AiUsageOutcome = (typeof AiUsageOutcome)[keyof typeof AiUsageOutcome];

/** Monthly quota utilization status (always presented in words, not color alone). */
export const AiQuotaStatus = {
  Ok: 'ok',
  Warning: 'warning',
  Exceeded: 'exceeded',
} as const;
export type AiQuotaStatus = (typeof AiQuotaStatus)[keyof typeof AiQuotaStatus];

/** Commercial/product tier for model access & subscription gating (`040-ai-model-tiers-and-fallback`). */
export const AiModelTier = {
  Free: 'free',
  Standard: 'standard',
  Pro: 'pro',
} as const;
export type AiModelTier = (typeof AiModelTier)[keyof typeof AiModelTier];

/** Human-friendly Repix Managed profile identifiers (`040-ai-model-tiers-and-fallback`). */
export const AiManagedProfileId = {
  FreeFast: 'free_fast',
  FreeUltraFast: 'free_ultra_fast',
  ProBalanced: 'pro_balanced',
  ProReasoning: 'pro_reasoning',
} as const;
export type AiManagedProfileId = (typeof AiManagedProfileId)[keyof typeof AiManagedProfileId];

export interface AiManagedProfileDto {
  id: AiManagedProfileId;
  tier: AiModelTier;
  provider: AiProviderId;
  model: string;
  available: boolean;
  recommended: boolean;
}

export interface AiModelCatalogEntryDto {
  provider: AiProviderId;
  model: string;
  displayName: string;
  tier: AiModelTier;
  supportsToolCalling: boolean;
  supportsStreaming: boolean;
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
}

export const AI_DEFAULT_PROVIDER: AiProviderId = AiProviderId.Gemini;
export const AI_DEFAULT_MODEL = 'gemini-3.5-flash-lite';
export const AI_DEFAULT_MONTHLY_TOKEN_LIMIT = 500_000;
export const AI_MANAGED_MAX_MONTHLY_TOKEN_LIMIT = 5_000_000;
export const AI_BYO_MAX_MONTHLY_TOKEN_LIMIT = 50_000_000;
export const AI_API_KEY_MIN_LENGTH = 10;
export const AI_API_KEY_MAX_LENGTH = 512;
export const AI_QUOTA_WARNING_THRESHOLD_PERCENT = 80;

/** Curated, vetted model catalog supporting Arabic/English structured tool calling. */
export const AI_MODEL_CATALOG: readonly AiModelCatalogEntryDto[] = [
  {
    provider: AiProviderId.Gemini,
    model: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash-Lite (Fast)',
    tier: AiModelTier.Standard,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 0.25,
    outputUsdPerMillion: 1.5,
  },
  {
    provider: AiProviderId.Gemini,
    model: 'gemini-3.8-flash',
    displayName: 'Gemini 3.8 Flash',
    tier: AiModelTier.Pro,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 0.75,
    outputUsdPerMillion: 3.75,
  },
  {
    provider: AiProviderId.Gemini,
    model: 'gemini-2.5-flash',
    displayName: 'Gemini 2.5 Flash (Legacy)',
    tier: AiModelTier.Standard,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 0.3,
    outputUsdPerMillion: 2.5,
  },
  {
    provider: AiProviderId.Gemini,
    model: 'gemini-2.5-pro',
    displayName: 'Gemini 2.5 Pro',
    tier: AiModelTier.Pro,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 1.25,
    outputUsdPerMillion: 10.0,
  },
  {
    provider: AiProviderId.OpenAi,
    model: 'gpt-4.1-mini',
    displayName: 'GPT-4.1 mini',
    tier: AiModelTier.Standard,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 0.4,
    outputUsdPerMillion: 1.6,
  },
  {
    provider: AiProviderId.OpenAi,
    model: 'gpt-4.1',
    displayName: 'GPT-4.1',
    tier: AiModelTier.Pro,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 2.0,
    outputUsdPerMillion: 8.0,
  },
  {
    provider: AiProviderId.Anthropic,
    model: 'claude-haiku-4-5',
    displayName: 'Claude Haiku 4.5',
    tier: AiModelTier.Standard,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 1.0,
    outputUsdPerMillion: 5.0,
  },
  {
    provider: AiProviderId.Anthropic,
    model: 'claude-sonnet-4-5',
    displayName: 'Claude Sonnet 4.5',
    tier: AiModelTier.Pro,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 3.0,
    outputUsdPerMillion: 15.0,
  },
  {
    provider: AiProviderId.OpenAiCompatible,
    model: 'openai/gpt-oss-120b',
    displayName: 'GPT-OSS 120B (Groq Free / Best Arabic & Tools)',
    tier: AiModelTier.Free,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 0,
    outputUsdPerMillion: 0,
  },
  {
    provider: AiProviderId.OpenAiCompatible,
    model: 'openai/gpt-oss-20b',
    displayName: 'GPT-OSS 20B (Groq Ultra-Fast)',
    tier: AiModelTier.Free,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 0,
    outputUsdPerMillion: 0,
  },
  {
    provider: AiProviderId.OpenAiCompatible,
    model: 'qwen/qwen-2.5-72b-instruct',
    displayName: 'Qwen 2.5 72B Instruct (OpenRouter)',
    tier: AiModelTier.Standard,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 0.35,
    outputUsdPerMillion: 0.4,
  },
  {
    provider: AiProviderId.OpenAiCompatible,
    model: 'deepseek-chat',
    displayName: 'DeepSeek V3 Chat',
    tier: AiModelTier.Standard,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 0.27,
    outputUsdPerMillion: 1.1,
  },
  {
    provider: AiProviderId.OpenAiCompatible,
    model: 'qwen2.5:14b',
    displayName: 'Qwen 2.5 14B (Self-Hosted Ollama / vLLM)',
    tier: AiModelTier.Free,
    supportsToolCalling: true,
    supportsStreaming: true,
    inputUsdPerMillion: 0,
    outputUsdPerMillion: 0,
  },
] as const;

export const AI_MODEL_ID_MIN_LENGTH = 2;
export const AI_MODEL_ID_MAX_LENGTH = 120;
export const AI_BASE_URL_MAX_LENGTH = 512;

export function findAiModel(
  provider: AiProviderId,
  model: string,
): AiModelCatalogEntryDto | undefined {
  return AI_MODEL_CATALOG.find((entry) => entry.provider === provider && entry.model === model);
}

/** Validates model selection; `openai_compatible` allows any non-empty custom model ID (e.g. Ollama/vLLM tags). */
export function isValidAiModelForProvider(provider: AiProviderId, model: string): boolean {
  const trimmed = model.trim();
  if (trimmed.length < AI_MODEL_ID_MIN_LENGTH || trimmed.length > AI_MODEL_ID_MAX_LENGTH) {
    return false;
  }
  if (provider === AiProviderId.OpenAiCompatible) {
    return /^[\w./:-]+$/.test(trimmed);
  }
  return findAiModel(provider, trimmed) !== undefined;
}

export interface AiCatalogDto {
  defaultProvider: AiProviderId;
  defaultModel: string;
  defaultMonthlyTokenLimit: number;
  managedMaxMonthlyTokenLimit: number;
  byoMaxMonthlyTokenLimit: number;
  models: AiModelCatalogEntryDto[];
  managedProfiles: AiManagedProfileDto[];
}

export interface WorkspaceAiConfigDto {
  mode: AiConfigMode;
  provider: AiProviderId;
  model: string;
  baseUrl?: string | null;
  hasApiKey: boolean;
  apiKeyHint: string | null;
  monthlyTokenLimit: number;
  /** When true, inbound customer messages are answered automatically from approved knowledge. */
  autoReplyEnabled: boolean;
  version: number;
  updatedByName: string | null;
  updatedAt: string | null;
}

export interface UpdateWorkspaceAiConfigInput {
  mode: AiConfigMode;
  provider: AiProviderId;
  model: string;
  baseUrl?: string | null;
  apiKey?: string;
  monthlyTokenLimit: number;
  autoReplyEnabled?: boolean;
  expectedVersion: number;
}

export interface TestAiConnectionInput {
  mode?: AiConfigMode;
  provider?: AiProviderId;
  model?: string;
  baseUrl?: string | null;
  apiKey?: string;
}

export interface AiConnectionTestResultDto {
  ok: boolean;
  mode: AiConfigMode;
  provider: AiProviderId;
  model: string;
  latencyMs: number;
  outcome: AiUsageOutcome;
  errorCode: string | null;
}

export interface AiUsageBreakdownItemDto {
  featureSource: AiFeatureSource;
  mode: AiConfigMode;
  requests: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface MonthlyAiUsageSummaryDto {
  month: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  monthlyTokenLimit: number;
  percentUsed: number;
  quotaStatus: AiQuotaStatus;
  estimatedCostUsd: number;
  breakdown: AiUsageBreakdownItemDto[];
}
