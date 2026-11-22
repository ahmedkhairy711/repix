import { AiManagedProfileId, AiProviderId, AiUsageOutcome } from '@repix/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildManagedFallbackCandidates,
  buildManagedProfiles,
  shouldAttemptManagedFailover,
  type PlatformManagedCredentialsMap,
} from './ai-managed-profiles.js';

function makeCreds(
  overrides: Partial<PlatformManagedCredentialsMap> = {},
): PlatformManagedCredentialsMap {
  return {
    geminiApiKey: '',
    openaiApiKey: '',
    anthropicApiKey: '',
    openaiCompatibleBaseUrl: '',
    openaiCompatibleApiKey: '',
    fallbackProvider: '',
    fallbackModel: '',
    ...overrides,
  };
}

describe('ai-managed-profiles', () => {
  it('marks only open-source free profiles available when only Groq/OpenAI-compatible env is configured', () => {
    const profiles = buildManagedProfiles(
      makeCreds({
        openaiCompatibleBaseUrl: 'https://api.groq.com/openai/v1',
        openaiCompatibleApiKey: 'gsk_test_1234567890',
      }),
      AiProviderId.OpenAiCompatible,
      'openai/gpt-oss-120b',
    );

    const freeFast = profiles.find((p) => p.id === AiManagedProfileId.FreeFast);
    const freeUltraFast = profiles.find((p) => p.id === AiManagedProfileId.FreeUltraFast);
    const proBalanced = profiles.find((p) => p.id === AiManagedProfileId.ProBalanced);
    const proReasoning = profiles.find((p) => p.id === AiManagedProfileId.ProReasoning);

    expect(freeFast?.available).toBe(true);
    expect(freeFast?.recommended).toBe(true);
    expect(freeUltraFast?.available).toBe(true);
    expect(proBalanced?.available).toBe(false);
    expect(proReasoning?.available).toBe(false);
  });

  it('builds a deduplicated failover chain starting with Groq 20B sibling, then explicit fallback, then secondary providers', () => {
    const creds = makeCreds({
      openaiCompatibleBaseUrl: 'https://api.groq.com/openai/v1',
      openaiCompatibleApiKey: 'gsk_test_1234567890',
      geminiApiKey: 'gem_test_1234567890',
      openaiApiKey: 'sk_test_1234567890',
      fallbackProvider: AiProviderId.OpenAi,
      fallbackModel: 'gpt-4.1-mini',
    });

    const chain = buildManagedFallbackCandidates(
      {
        provider: AiProviderId.OpenAiCompatible,
        model: 'openai/gpt-oss-120b',
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'gsk_test_1234567890',
      },
      creds,
    );

    expect(chain.map((c) => `${c.provider}:${c.model}`)).toEqual([
      'openai_compatible:openai/gpt-oss-20b',
      'openai:gpt-4.1-mini',
      'gemini:gemini-3.5-flash-lite',
    ]);
  });

  it('evaluates failover eligibility strictly for rate limits, timeouts, provider errors, and cross-provider auth errors', () => {
    expect(shouldAttemptManagedFailover(AiUsageOutcome.RateLimited, false)).toBe(true);
    expect(shouldAttemptManagedFailover(AiUsageOutcome.Timeout, false)).toBe(true);
    expect(shouldAttemptManagedFailover(AiUsageOutcome.ProviderError, false)).toBe(true);
    expect(shouldAttemptManagedFailover(AiUsageOutcome.AuthError, false)).toBe(false);
    expect(shouldAttemptManagedFailover(AiUsageOutcome.AuthError, true)).toBe(true);
    expect(shouldAttemptManagedFailover(AiUsageOutcome.QuotaExceeded, true)).toBe(false);
    expect(shouldAttemptManagedFailover(AiUsageOutcome.InvalidRequest, true)).toBe(false);
  });
});
