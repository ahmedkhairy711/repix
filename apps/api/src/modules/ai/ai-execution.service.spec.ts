import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  AiConfigMode,
  AiFeatureSource,
  AiProviderId,
  AiUsageOutcome,
  AuthErrorCode,
} from '@repix/contracts';
import { vi } from 'vitest';
import type { Env } from '../../config/env.validation.js';
import { AuditService } from '../audit/audit.service.js';
import { AiConfigService } from './ai-config.service.js';
import { AiExecutionService } from './ai-execution.service.js';
import type { ManagedCredentialsCandidate } from './ai-managed-profiles.js';
import { AI_PROVIDER_FACTORY, AiExecutionError } from './ai-provider.port.js';
import { AiUsageService } from './ai-usage.service.js';
import { MockAiAdapter } from './providers/mock-ai.adapter.js';

interface HarnessOptions {
  primaryCreds?: {
    mode: AiConfigMode;
    provider: AiProviderId;
    model: string;
    baseUrl: string | null;
    apiKey: string;
    monthlyTokenLimit: number;
  };
  fallbacks?: ManagedCredentialsCandidate[];
  adaptersByKey?: Map<string, MockAiAdapter>;
}

async function createHarness(options: HarnessOptions = {}) {
  const adapter = new MockAiAdapter();
  const createProvider = vi.fn<
    (provider: AiProviderId, apiKey: string, baseUrl?: string | null) => MockAiAdapter
  >((provider) => options.adaptersByKey?.get(provider) ?? adapter);
  const assertWithinMonthlyQuota = vi
    .fn<(tenantId: string, limit?: number) => Promise<void>>()
    .mockResolvedValue(undefined);
  const recordEvent = vi.fn<() => Promise<number>>().mockResolvedValue(800);
  const recordAudit = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

  const configValues: Env = {
    NODE_ENV: 'test',
    PORT: 3000,
    CORS_ORIGINS: [],
    DATABASE_URL: 'postgresql://repix:repix@localhost:5433/repix',
    DATABASE_CA_CERT: '',
    SESSION_COOKIE_NAME: 'repix_session',
    SESSION_COOKIE_SAME_SITE: 'lax',
    SESSION_COOKIE_DOMAIN: '',
    SESSION_TTL_DAYS: 30,
    TRUST_PROXY: false,
    WEB_APP_URL: 'http://localhost:5173',
    OAUTH_STATE_SECRET: 'unit-test-oauth-state-secret-min-32-chars!',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
    GOOGLE_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/google/callback',
    CREDENTIALS_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
    REDIS_URL: 'redis://localhost:6379',
    META_APP_SECRET: '',
    META_WEBHOOK_VERIFY_TOKEN: '',
    META_GRAPH_API_VERSION: 'v25.0',
    AI_DEFAULT_PROVIDER: AiProviderId.Gemini,
    AI_DEFAULT_MODEL: 'gemini-2.5-flash',
    AI_REQUEST_TIMEOUT_MS: 30_000,
    AI_GEMINI_API_KEY: '',
    AI_OPENAI_API_KEY: '',
    AI_ANTHROPIC_API_KEY: '',
    AI_OPENAI_COMPATIBLE_BASE_URL: '',
    AI_OPENAI_COMPATIBLE_API_KEY: '',
    AI_FALLBACK_PROVIDER: '',
    AI_FALLBACK_MODEL: '',
    ALLOW_LOCAL_DEV_EGRESS: false,
    RESEND_API_KEY: '',
    MAIL_FROM: 'Repix <no-reply@repix.ai>',
    RESEND_API_URL: 'https://api.resend.com/emails',
    SENTRY_DSN: '',
    PLATFORM_ADMIN_EMAILS: [],
    DEFAULT_TRIAL_DAYS: 30,
  };

  const primaryCreds = options.primaryCreds ?? {
    mode: AiConfigMode.Managed,
    provider: AiProviderId.Gemini,
    model: 'gemini-2.5-flash',
    baseUrl: null,
    apiKey: 'managed-secret',
    monthlyTokenLimit: 1000,
  };

  const moduleRef = await Test.createTestingModule({
    providers: [
      AiExecutionService,
      { provide: AI_PROVIDER_FACTORY, useValue: { create: createProvider } },
      {
        provide: AiConfigService,
        useValue: {
          resolveCredentialsForExecution: vi
            .fn<() => Promise<unknown>>()
            .mockResolvedValue(primaryCreds),
          resolveManagedFallbackCandidates: vi
            .fn<() => ManagedCredentialsCandidate[]>()
            .mockReturnValue(options.fallbacks ?? []),
          resolveDraftOrSavedCredentialsForTest: vi.fn<() => Promise<unknown>>().mockResolvedValue({
            mode: AiConfigMode.ByoKey,
            provider: AiProviderId.OpenAi,
            model: 'gpt-4.1-mini',
            baseUrl: null,
            apiKey: 'sk-draft-12345678',
          }),
        },
      },
      {
        provide: AiUsageService,
        useValue: { assertWithinMonthlyQuota, recordEvent },
      },
      {
        provide: AuditService,
        useValue: { record: recordAudit },
      },
      {
        provide: ConfigService,
        useValue: new ConfigService<Env, true>(configValues),
      },
    ],
  }).compile();

  return {
    service: moduleRef.get(AiExecutionService),
    adapter,
    createProvider,
    assertWithinMonthlyQuota,
    recordEvent,
    recordAudit,
  };
}

describe('AiExecutionService', () => {
  it('blocks execution before calling the provider adapter when monthly quota is exceeded', async () => {
    const { service, adapter, createProvider, assertWithinMonthlyQuota, recordEvent } =
      await createHarness();
    assertWithinMonthlyQuota.mockRejectedValue(
      new AiExecutionError(
        AiUsageOutcome.QuotaExceeded,
        AuthErrorCode.AiQuotaExceeded,
        'Quota reached',
      ),
    );

    await expect(
      service.generate({
        tenantId: 't-1',
        featureSource: AiFeatureSource.Copilot,
        messages: [{ role: 'user', content: 'مرحبا' }],
      }),
    ).rejects.toMatchObject({
      outcome: AiUsageOutcome.QuotaExceeded,
      errorCode: AuthErrorCode.AiQuotaExceeded,
    });

    expect(createProvider).not.toHaveBeenCalled();
    expect(adapter.calls).toHaveLength(0);
    expect(recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 't-1',
        outcome: AiUsageOutcome.QuotaExceeded,
        totalTokens: 0,
      }),
    );
  });

  it('records usage and returns normalized result on successful generate() and stream()', async () => {
    const { service, adapter, recordEvent } = await createHarness();
    adapter.enqueueResult({
      text: 'تم العثور على العميل',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 100,
      completionTokens: 50,
      totalTokens: 150,
    });

    const result = await service.generate({
      tenantId: 't-1',
      featureSource: AiFeatureSource.Copilot,
      messages: [{ role: 'user', content: 'ابحث عن عميل' }],
    });

    expect(result.text).toBe('تم العثور على العميل');
    expect(result.usage.estimatedCostMicroUsd).toBe(800);
    expect(recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 't-1',
        outcome: AiUsageOutcome.Success,
        totalTokens: 150,
      }),
    );

    adapter.enqueueResult({
      text: 'أهلاً بك',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 20,
      completionTokens: 10,
      totalTokens: 30,
    });

    const chunks = [];
    for await (const ev of service.stream({
      tenantId: 't-1',
      featureSource: AiFeatureSource.Messaging,
      messages: [{ role: 'user', content: 'سلام' }],
    })) {
      chunks.push(ev);
    }
    expect(chunks.at(-1)?.type).toBe('completed');
  });

  it('automatically fails over in Repix Managed mode when primary hits rate limit on generate() and stream()', async () => {
    const primaryAdapter = new MockAiAdapter();
    const fallbackAdapter = new MockAiAdapter();
    primaryAdapter.enqueueError(Object.assign(new Error('Rate limit hit'), { statusCode: 429 }));
    fallbackAdapter.enqueueResult({
      text: 'رد ناجح من المزوّد الاحتياطي',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 40,
      completionTokens: 20,
      totalTokens: 60,
    });

    const { service, recordEvent } = await createHarness({
      primaryCreds: {
        mode: AiConfigMode.Managed,
        provider: AiProviderId.OpenAiCompatible,
        model: 'openai/gpt-oss-120b',
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'gsk_primary',
        monthlyTokenLimit: 100_000,
      },
      fallbacks: [
        {
          provider: AiProviderId.Gemini,
          model: 'gemini-3.5-flash-lite',
          baseUrl: null,
          apiKey: 'gem_fallback',
        },
      ],
      adaptersByKey: new Map([
        [AiProviderId.OpenAiCompatible, primaryAdapter],
        [AiProviderId.Gemini, fallbackAdapter],
      ]),
    });

    const generated = await service.generate({
      tenantId: 't-1',
      featureSource: AiFeatureSource.Copilot,
      messages: [{ role: 'user', content: 'مرحبا' }],
    });

    expect(generated.provider).toBe(AiProviderId.Gemini);
    expect(generated.model).toBe('gemini-3.5-flash-lite');
    expect(generated.text).toBe('رد ناجح من المزوّد الاحتياطي');
    expect(recordEvent).toHaveBeenCalledTimes(1);
    expect(recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: AiProviderId.Gemini,
        model: 'gemini-3.5-flash-lite',
        outcome: AiUsageOutcome.Success,
      }),
    );

    primaryAdapter.enqueueError(
      Object.assign(new Error('429 Too Many Requests'), { statusCode: 429 }),
    );
    fallbackAdapter.enqueueResult({
      text: 'بث ناجح من الاحتياطي',
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: 15,
      completionTokens: 10,
      totalTokens: 25,
    });

    const streamEvents = [];
    for await (const ev of service.stream({
      tenantId: 't-1',
      featureSource: AiFeatureSource.Copilot,
      messages: [{ role: 'user', content: 'اختبار البث' }],
    })) {
      streamEvents.push(ev);
    }
    expect(streamEvents.at(-1)).toMatchObject({
      type: 'completed',
      result: { provider: AiProviderId.Gemini },
    });
  });

  it('never fails over to platform providers in BYO-Key mode', async () => {
    const primaryAdapter = new MockAiAdapter();
    const fallbackAdapter = new MockAiAdapter();
    primaryAdapter.enqueueError(Object.assign(new Error('Rate limit hit'), { statusCode: 429 }));

    const { service } = await createHarness({
      primaryCreds: {
        mode: AiConfigMode.ByoKey,
        provider: AiProviderId.OpenAiCompatible,
        model: 'openai/gpt-oss-120b',
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'gsk_customer_key',
        monthlyTokenLimit: 100_000,
      },
      fallbacks: [
        {
          provider: AiProviderId.Gemini,
          model: 'gemini-3.5-flash-lite',
          baseUrl: null,
          apiKey: 'gem_platform',
        },
      ],
      adaptersByKey: new Map([
        [AiProviderId.OpenAiCompatible, primaryAdapter],
        [AiProviderId.Gemini, fallbackAdapter],
      ]),
    });

    await expect(
      service.generate({
        tenantId: 't-1',
        featureSource: AiFeatureSource.Copilot,
        messages: [{ role: 'user', content: 'مرحبا' }],
      }),
    ).rejects.toMatchObject({ outcome: AiUsageOutcome.RateLimited });
    expect(fallbackAdapter.calls).toHaveLength(0);
  });

  it('returns structured failure result on testConnection() auth error and records audit', async () => {
    const { service, adapter, recordAudit } = await createHarness();
    adapter.setPingError(
      Object.assign(new Error('Invalid API key sk-draft-12345678'), { statusCode: 401 }),
    );

    const result = await service.testConnection('t-1', 'u-1', {
      mode: AiConfigMode.ByoKey,
      provider: AiProviderId.OpenAi,
      model: 'gpt-4.1-mini',
      apiKey: 'sk-draft-12345678',
    });

    expect(result.ok).toBe(false);
    expect(result.outcome).toBe(AiUsageOutcome.AuthError);
    expect(result.errorCode).toBe('AI_AUTH_ERROR');
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ai_config.connection_tested' }),
    );
  });
});
