import { AiConfigMode, AiProviderId, type WorkspaceAiConfigDto } from '@repix/contracts';
import { describe, expect, it } from 'vitest';
import {
  getMonthlyLimitPresets,
  hasAiSettingsChanges,
  validateAiSettingsForm,
} from './ai-settings-validation';

const SAVED_MANAGED: WorkspaceAiConfigDto = {
  mode: AiConfigMode.Managed,
  provider: AiProviderId.OpenAiCompatible,
  model: 'openai/gpt-oss-120b',
  baseUrl: null,
  hasApiKey: false,
  apiKeyHint: null,
  monthlyTokenLimit: 500_000,
  autoReplyEnabled: false,
  version: 1,
  updatedByName: null,
  updatedAt: null,
};

describe('validateAiSettingsForm', () => {
  it('returns per-field errors for missing model, invalid baseUrl, missing cloud key, and out-of-range limit', () => {
    const res = validateAiSettingsForm(
      {
        mode: AiConfigMode.ByoKey,
        provider: AiProviderId.OpenAiCompatible,
        model: '   ',
        baseUrl: 'not-a-url',
        apiKeyInput: '',
        monthlyLimitInput: '0',
        autoReplyEnabled: false,
      },
      { savedConfig: SAVED_MANAGED, maxLimit: 50_000_000, checkMonthlyLimit: true },
    );

    expect(res.ok).toBe(false);
    expect(res.fieldErrors.model).toBe('aiErrorModelRequired');
    expect(res.fieldErrors.baseUrl).toBe('aiErrorBaseUrlProtocol');
    expect(res.fieldErrors.monthlyLimit).toBe('aiErrorInvalidLimit');
  });

  it('requires API key for hosted Open-Source endpoints like Groq when no key is saved', () => {
    const res = validateAiSettingsForm(
      {
        mode: AiConfigMode.ByoKey,
        provider: AiProviderId.OpenAiCompatible,
        model: 'openai/gpt-oss-120b',
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKeyInput: '',
        monthlyLimitInput: '500000',
        autoReplyEnabled: false,
      },
      { savedConfig: SAVED_MANAGED, maxLimit: 50_000_000, checkMonthlyLimit: true },
    );

    expect(res.ok).toBe(false);
    expect(res.fieldErrors.apiKey).toBe('aiErrorCloudKeyRequired');
  });

  it('rejects API keys with spaces or shorter than minimum length', () => {
    const withSpaces = validateAiSettingsForm(
      {
        mode: AiConfigMode.ByoKey,
        provider: AiProviderId.OpenAi,
        model: 'gpt-4.1-mini',
        baseUrl: '',
        apiKeyInput: 'sk-1234 567890',
        monthlyLimitInput: '500000',
        autoReplyEnabled: false,
      },
      { savedConfig: SAVED_MANAGED, maxLimit: 50_000_000, checkMonthlyLimit: true },
    );
    expect(withSpaces.fieldErrors.apiKey).toBe('aiErrorApiKeySpaces');

    const tooShort = validateAiSettingsForm(
      {
        mode: AiConfigMode.ByoKey,
        provider: AiProviderId.OpenAi,
        model: 'gpt-4.1-mini',
        baseUrl: '',
        apiKeyInput: 'sk-1',
        monthlyLimitInput: '500000',
        autoReplyEnabled: false,
      },
      { savedConfig: SAVED_MANAGED, maxLimit: 50_000_000, checkMonthlyLimit: true },
    );
    expect(tooShort.fieldErrors.apiKey).toBe('aiErrorApiKeyTooShort');
  });

  it('allows self-hosted Ollama without API key and skips limit check when testing connection', () => {
    const res = validateAiSettingsForm(
      {
        mode: AiConfigMode.ByoKey,
        provider: AiProviderId.OpenAiCompatible,
        model: 'qwen2.5:14b',
        baseUrl: 'http://localhost:11434/v1',
        apiKeyInput: '',
        monthlyLimitInput: 'not-a-number',
        autoReplyEnabled: false,
      },
      { savedConfig: SAVED_MANAGED, maxLimit: 50_000_000, checkMonthlyLimit: false },
    );

    expect(res.ok).toBe(true);
    expect(res.fieldErrors).toEqual({});
  });
});

describe('hasAiSettingsChanges & getMonthlyLimitPresets', () => {
  it('detects dirty changes accurately', () => {
    expect(
      hasAiSettingsChanges(
        {
          mode: AiConfigMode.Managed,
          provider: AiProviderId.OpenAiCompatible,
          model: 'openai/gpt-oss-120b',
          baseUrl: '',
          apiKeyInput: '',
          monthlyLimitInput: '500000',
          autoReplyEnabled: false,
        },
        SAVED_MANAGED,
      ),
    ).toBe(false);

    expect(
      hasAiSettingsChanges(
        {
          mode: AiConfigMode.Managed,
          provider: AiProviderId.OpenAiCompatible,
          model: 'openai/gpt-oss-20b',
          baseUrl: '',
          apiKeyInput: '',
          monthlyLimitInput: '500000',
          autoReplyEnabled: false,
        },
        SAVED_MANAGED,
      ),
    ).toBe(true);
  });

  it('filters monthly limit presets to maxLimit', () => {
    expect(getMonthlyLimitPresets(5_000_000).map((p) => p.label)).toEqual([
      '250K',
      '500K',
      '1M',
      '5M',
    ]);
    expect(getMonthlyLimitPresets(50_000_000).map((p) => p.label)).toEqual([
      '250K',
      '500K',
      '1M',
      '5M',
      '20M',
    ]);
  });
});
