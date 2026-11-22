import type { ConfigService } from '@nestjs/config';
import {
  AiManagedProfileId,
  AiModelTier,
  AiProviderId,
  AiUsageOutcome,
  type AiManagedProfileDto,
} from '@repix/contracts';
import type { Env } from '../../config/env.validation.js';

export interface PlatformManagedCredentialsMap {
  geminiApiKey: string;
  openaiApiKey: string;
  anthropicApiKey: string;
  openaiCompatibleBaseUrl: string;
  openaiCompatibleApiKey: string;
  fallbackProvider: AiProviderId | '';
  fallbackModel: string;
}

export function extractPlatformCredentialsMap(
  configService: ConfigService<Env, true>,
): PlatformManagedCredentialsMap {
  return {
    geminiApiKey: configService.get('AI_GEMINI_API_KEY', { infer: true }),
    openaiApiKey: configService.get('AI_OPENAI_API_KEY', { infer: true }),
    anthropicApiKey: configService.get('AI_ANTHROPIC_API_KEY', { infer: true }),
    openaiCompatibleBaseUrl: configService.get('AI_OPENAI_COMPATIBLE_BASE_URL', { infer: true }),
    openaiCompatibleApiKey: configService.get('AI_OPENAI_COMPATIBLE_API_KEY', { infer: true }),
    fallbackProvider: configService.get('AI_FALLBACK_PROVIDER', { infer: true }),
    fallbackModel: configService.get('AI_FALLBACK_MODEL', { infer: true }),
  };
}

export function lookupManagedProviderCredentials(
  provider: AiProviderId,
  creds: PlatformManagedCredentialsMap,
): { apiKey: string; baseUrl: string | null; missingReason: string | null } {
  switch (provider) {
    case AiProviderId.Gemini:
      return {
        apiKey: creds.geminiApiKey,
        baseUrl: null,
        missingReason:
          creds.geminiApiKey.length === 0
            ? 'Platform managed credentials for gemini are not configured'
            : null,
      };
    case AiProviderId.OpenAi:
      return {
        apiKey: creds.openaiApiKey,
        baseUrl: null,
        missingReason:
          creds.openaiApiKey.length === 0
            ? 'Platform managed credentials for openai are not configured'
            : null,
      };
    case AiProviderId.Anthropic:
      return {
        apiKey: creds.anthropicApiKey,
        baseUrl: null,
        missingReason:
          creds.anthropicApiKey.length === 0
            ? 'Platform managed credentials for anthropic are not configured'
            : null,
      };
    case AiProviderId.OpenAiCompatible:
      return {
        apiKey: creds.openaiCompatibleApiKey,
        baseUrl: creds.openaiCompatibleBaseUrl.length > 0 ? creds.openaiCompatibleBaseUrl : null,
        missingReason:
          creds.openaiCompatibleBaseUrl.length === 0
            ? 'Platform managed OpenAI-compatible base URL is not configured'
            : null,
      };
    default: {
      const exhaustive: never = provider;
      throw new Error(`Unsupported AI provider: ${String(exhaustive)}`);
    }
  }
}

export interface ManagedCredentialsCandidate {
  provider: AiProviderId;
  model: string;
  baseUrl: string | null;
  apiKey: string;
}

const FREE_PRIMARY_MODEL = 'openai/gpt-oss-120b';
const FREE_FAST_MODEL = 'openai/gpt-oss-20b';

export function isPlatformProviderConfigured(
  provider: AiProviderId,
  creds: PlatformManagedCredentialsMap,
): boolean {
  switch (provider) {
    case AiProviderId.Gemini:
      return creds.geminiApiKey.length > 0;
    case AiProviderId.OpenAi:
      return creds.openaiApiKey.length > 0;
    case AiProviderId.Anthropic:
      return creds.anthropicApiKey.length > 0;
    case AiProviderId.OpenAiCompatible:
      return creds.openaiCompatibleBaseUrl.length > 0;
    default: {
      const exhaustive: never = provider;
      throw new Error(`Unsupported AI provider: ${String(exhaustive)}`);
    }
  }
}

export function buildManagedProfiles(
  creds: PlatformManagedCredentialsMap,
  defaultProvider: AiProviderId,
  defaultModel: string,
): AiManagedProfileDto[] {
  const hasOpenSource = isPlatformProviderConfigured(AiProviderId.OpenAiCompatible, creds);
  const hasGemini = isPlatformProviderConfigured(AiProviderId.Gemini, creds);
  const hasOpenAi = isPlatformProviderConfigured(AiProviderId.OpenAi, creds);
  const hasAnthropic = isPlatformProviderConfigured(AiProviderId.Anthropic, creds);

  const proBalancedProvider = hasGemini || !hasOpenAi ? AiProviderId.Gemini : AiProviderId.OpenAi;
  const proBalancedModel =
    proBalancedProvider === AiProviderId.Gemini ? 'gemini-3.5-flash-lite' : 'gpt-4.1-mini';

  const proReasoningProvider = hasAnthropic
    ? AiProviderId.Anthropic
    : hasOpenAi
      ? AiProviderId.OpenAi
      : AiProviderId.Gemini;
  const proReasoningModel =
    proReasoningProvider === AiProviderId.Anthropic
      ? 'claude-sonnet-4-5'
      : proReasoningProvider === AiProviderId.OpenAi
        ? 'gpt-4.1'
        : 'gemini-2.5-pro';

  const profiles: AiManagedProfileDto[] = [
    {
      id: AiManagedProfileId.FreeFast,
      tier: AiModelTier.Free,
      provider: AiProviderId.OpenAiCompatible,
      model: FREE_PRIMARY_MODEL,
      available: hasOpenSource,
      recommended: false,
    },
    {
      id: AiManagedProfileId.FreeUltraFast,
      tier: AiModelTier.Free,
      provider: AiProviderId.OpenAiCompatible,
      model: FREE_FAST_MODEL,
      available: hasOpenSource,
      recommended: false,
    },
    {
      id: AiManagedProfileId.ProBalanced,
      tier: AiModelTier.Standard,
      provider: proBalancedProvider,
      model: proBalancedModel,
      available: hasGemini || hasOpenAi,
      recommended: false,
    },
    {
      id: AiManagedProfileId.ProReasoning,
      tier: AiModelTier.Pro,
      provider: proReasoningProvider,
      model: proReasoningModel,
      available: hasAnthropic || hasOpenAi || hasGemini,
      recommended: false,
    },
  ];

  const exactDefault = profiles.find(
    (profile) =>
      profile.available && profile.provider === defaultProvider && profile.model === defaultModel,
  );
  if (exactDefault) {
    exactDefault.recommended = true;
    return profiles;
  }

  const firstAvailable = profiles.find((profile) => profile.available);
  if (firstAvailable) {
    firstAvailable.recommended = true;
  }
  return profiles;
}

function resolveCandidateForProvider(
  provider: AiProviderId,
  model: string,
  creds: PlatformManagedCredentialsMap,
): ManagedCredentialsCandidate | null {
  if (!isPlatformProviderConfigured(provider, creds)) {
    return null;
  }
  switch (provider) {
    case AiProviderId.Gemini:
      return { provider, model, baseUrl: null, apiKey: creds.geminiApiKey };
    case AiProviderId.OpenAi:
      return { provider, model, baseUrl: null, apiKey: creds.openaiApiKey };
    case AiProviderId.Anthropic:
      return { provider, model, baseUrl: null, apiKey: creds.anthropicApiKey };
    case AiProviderId.OpenAiCompatible:
      return {
        provider,
        model,
        baseUrl: creds.openaiCompatibleBaseUrl,
        apiKey: creds.openaiCompatibleApiKey,
      };
    default: {
      const exhaustive: never = provider;
      throw new Error(`Unsupported AI provider: ${String(exhaustive)}`);
    }
  }
}

/**
 * Builds an ordered, deduplicated failover chain for `Repix Managed` executions.
 * Never includes the primary `(provider, model)` pair.
 */
export function buildManagedFallbackCandidates(
  primary: Pick<ManagedCredentialsCandidate, 'provider' | 'model' | 'baseUrl' | 'apiKey'>,
  creds: PlatformManagedCredentialsMap,
): ManagedCredentialsCandidate[] {
  const seen = new Set<string>([`${primary.provider}:${primary.model}`]);
  const out: ManagedCredentialsCandidate[] = [];

  const pushUnique = (candidate: ManagedCredentialsCandidate | null): void => {
    if (!candidate) {
      return;
    }
    const key = `${candidate.provider}:${candidate.model}`;
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    out.push(candidate);
  };

  // 1. Same-provider fast Groq/open-source sibling (separate rate-limit bucket).
  if (
    primary.provider === AiProviderId.OpenAiCompatible &&
    primary.model === FREE_PRIMARY_MODEL &&
    primary.baseUrl
  ) {
    pushUnique({
      provider: AiProviderId.OpenAiCompatible,
      model: FREE_FAST_MODEL,
      baseUrl: primary.baseUrl,
      apiKey: primary.apiKey,
    });
  }

  // 2. Explicit operator-configured fallback from environment variables.
  if (creds.fallbackProvider && creds.fallbackModel.length > 0) {
    pushUnique(resolveCandidateForProvider(creds.fallbackProvider, creds.fallbackModel, creds));
  }

  // 3. Secondary configured managed providers in cost-efficient order.
  pushUnique(resolveCandidateForProvider(AiProviderId.OpenAiCompatible, FREE_PRIMARY_MODEL, creds));
  pushUnique(resolveCandidateForProvider(AiProviderId.OpenAiCompatible, FREE_FAST_MODEL, creds));
  pushUnique(resolveCandidateForProvider(AiProviderId.Gemini, 'gemini-3.5-flash-lite', creds));
  pushUnique(resolveCandidateForProvider(AiProviderId.OpenAi, 'gpt-4.1-mini', creds));
  pushUnique(resolveCandidateForProvider(AiProviderId.Anthropic, 'claude-haiku-4-5', creds));

  return out;
}

/**
 * Decides whether a failed managed attempt should roll over to the next candidate.
 * Hard tenant quotas and invalid requests never fail over; auth errors only fail over
 * when switching to a different provider with independent credentials.
 */
export function shouldAttemptManagedFailover(
  outcome: AiUsageOutcome,
  switchingProvider: boolean,
): boolean {
  switch (outcome) {
    case AiUsageOutcome.RateLimited:
    case AiUsageOutcome.Timeout:
    case AiUsageOutcome.ProviderError:
    case AiUsageOutcome.ProviderNotConfigured:
      return true;
    case AiUsageOutcome.AuthError:
      return switchingProvider;
    case AiUsageOutcome.QuotaExceeded:
    case AiUsageOutcome.InvalidRequest:
    case AiUsageOutcome.Success:
      return false;
    default: {
      const exhaustive: never = outcome;
      throw new Error(`Unsupported AI usage outcome: ${String(exhaustive)}`);
    }
  }
}
