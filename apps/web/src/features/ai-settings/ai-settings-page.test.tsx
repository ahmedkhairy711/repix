import {
  AiConfigMode,
  AiFeatureSource,
  AiManagedProfileId,
  AiModelTier,
  AiProviderId,
  AiQuotaStatus,
  AiUsageOutcome,
  LanguageCode,
  TenantRole,
} from '@repix/contracts';
import type {
  AiCatalogDto,
  MonthlyAiUsageSummaryDto,
  SessionStateDto,
  WorkspaceAiConfigDto,
} from '@repix/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as authProvider from '@/features/auth/auth-provider';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { aiSettingsApi } from './ai-settings-api';
import { AiSettingsPage } from './ai-settings-page';

const CATALOG: AiCatalogDto = {
  defaultProvider: AiProviderId.OpenAiCompatible,
  defaultModel: 'openai/gpt-oss-120b',
  defaultMonthlyTokenLimit: 500_000,
  managedMaxMonthlyTokenLimit: 5_000_000,
  byoMaxMonthlyTokenLimit: 50_000_000,
  models: [
    {
      provider: AiProviderId.Gemini,
      model: 'gemini-2.5-flash',
      displayName: 'Gemini 2.5 Flash',
      tier: AiModelTier.Standard,
      supportsToolCalling: true,
      supportsStreaming: true,
      inputUsdPerMillion: 0.3,
      outputUsdPerMillion: 2.5,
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
      provider: AiProviderId.OpenAiCompatible,
      model: 'openai/gpt-oss-120b',
      displayName: 'GPT-OSS 120B (Groq Free)',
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
  ],
  managedProfiles: [
    {
      id: AiManagedProfileId.FreeFast,
      tier: AiModelTier.Free,
      provider: AiProviderId.OpenAiCompatible,
      model: 'openai/gpt-oss-120b',
      available: true,
      recommended: true,
    },
    {
      id: AiManagedProfileId.FreeUltraFast,
      tier: AiModelTier.Free,
      provider: AiProviderId.OpenAiCompatible,
      model: 'openai/gpt-oss-20b',
      available: true,
      recommended: false,
    },
    {
      id: AiManagedProfileId.ProBalanced,
      tier: AiModelTier.Standard,
      provider: AiProviderId.Gemini,
      model: 'gemini-3.5-flash-lite',
      available: false,
      recommended: false,
    },
    {
      id: AiManagedProfileId.ProReasoning,
      tier: AiModelTier.Pro,
      provider: AiProviderId.Anthropic,
      model: 'claude-sonnet-4-5',
      available: false,
      recommended: false,
    },
  ],
};

function makeSession(role: TenantRole): SessionStateDto {
  return {
    user: {
      id: 'user-1',
      email: 'user@example.com',
      fullName: 'Sara Ahmed',
      preferredLanguage: LanguageCode.English,
    },
    activeWorkspace: {
      id: 'ws-1',
      name: 'Acme CRM',
      slug: 'acme',
      defaultLanguage: LanguageCode.English,
      timezone: 'Africa/Cairo',
      role,
    },
    workspaces: [],
  };
}

function renderPage(role: TenantRole) {
  vi.spyOn(authProvider, 'useAuth').mockReturnValue({
    status: 'authenticated',
    session: makeSession(role),
    startGoogleSignIn: vi.fn<authProvider.AuthContextValue['startGoogleSignIn']>(),
    logout: vi.fn<authProvider.AuthContextValue['logout']>().mockResolvedValue(undefined),
    createWorkspace: vi.fn<authProvider.AuthContextValue['createWorkspace']>(),
    switchWorkspace: vi.fn<authProvider.AuthContextValue['switchWorkspace']>(),
    applySession: vi.fn<authProvider.AuthContextValue['applySession']>(),
    refreshSession: vi
      .fn<authProvider.AuthContextValue['refreshSession']>()
      .mockResolvedValue(undefined),
  });

  return render(
    <LocaleProvider initialLocale={LanguageCode.English}>
      <AiSettingsPage />
    </LocaleProvider>,
  );
}

describe('AiSettingsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders masked BYO-Key hint, textual warning quota badge, and test connection feedback for Owner', async () => {
    const config: WorkspaceAiConfigDto = {
      mode: AiConfigMode.ByoKey,
      provider: AiProviderId.OpenAi,
      model: 'gpt-4.1-mini',
      hasApiKey: true,
      apiKeyHint: '9876',
      monthlyTokenLimit: 100_000,
      autoReplyEnabled: false,
      version: 2,
      updatedByName: 'Sara Ahmed',
      updatedAt: '2026-11-20T10:00:00.000Z',
    };
    const usage: MonthlyAiUsageSummaryDto = {
      month: '2026-11',
      totalRequests: 12,
      successfulRequests: 11,
      failedRequests: 1,
      promptTokens: 60_000,
      completionTokens: 25_000,
      totalTokens: 85_000,
      monthlyTokenLimit: 100_000,
      percentUsed: 85,
      quotaStatus: AiQuotaStatus.Warning,
      estimatedCostUsd: 0.064,
      breakdown: [
        {
          featureSource: AiFeatureSource.Copilot,
          mode: AiConfigMode.ByoKey,
          requests: 12,
          totalTokens: 85_000,
          estimatedCostUsd: 0.064,
        },
      ],
    };

    vi.spyOn(aiSettingsApi, 'getCatalog').mockResolvedValue(CATALOG);
    vi.spyOn(aiSettingsApi, 'getConfig').mockResolvedValue(config);
    vi.spyOn(aiSettingsApi, 'getUsage').mockResolvedValue(usage);
    vi.spyOn(aiSettingsApi, 'testConnection').mockResolvedValue({
      ok: true,
      mode: AiConfigMode.ByoKey,
      provider: AiProviderId.OpenAi,
      model: 'gpt-4.1-mini',
      latencyMs: 240,
      outcome: AiUsageOutcome.Success,
      errorCode: null,
    });

    const user = userEvent.setup();
    renderPage(TenantRole.Owner);

    await waitFor(() => {
      expect(screen.getByText(/9876/)).toBeInTheDocument();
    });
    expect(screen.getByText('Nearing limit')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Test connection/i }));
    await waitFor(() => {
      expect(screen.getByText(/240 ms/)).toBeInTheDocument();
    });
  });

  it('shows read-only view without mutation controls or key hints for Agent', async () => {
    const config: WorkspaceAiConfigDto = {
      mode: AiConfigMode.ByoKey,
      provider: AiProviderId.Gemini,
      model: 'gemini-2.5-flash',
      hasApiKey: false,
      apiKeyHint: null,
      monthlyTokenLimit: 500_000,
      autoReplyEnabled: true,
      version: 1,
      updatedByName: null,
      updatedAt: null,
    };
    const usage: MonthlyAiUsageSummaryDto = {
      month: '2026-11',
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      monthlyTokenLimit: 500_000,
      percentUsed: 0,
      quotaStatus: AiQuotaStatus.Ok,
      estimatedCostUsd: 0,
      breakdown: [],
    };

    vi.spyOn(aiSettingsApi, 'getCatalog').mockResolvedValue(CATALOG);
    vi.spyOn(aiSettingsApi, 'getConfig').mockResolvedValue(config);
    vi.spyOn(aiSettingsApi, 'getUsage').mockResolvedValue(usage);

    renderPage(TenantRole.Agent);

    await waitFor(() => {
      expect(screen.getByText('Read-only')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Save settings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Test connection/i })).not.toBeInTheDocument();
  });

  it('lets an Owner configure an Open-Source OpenAI-Compatible provider via 1-click presets', async () => {
    const config: WorkspaceAiConfigDto = {
      mode: AiConfigMode.Managed,
      provider: AiProviderId.Gemini,
      model: 'gemini-2.5-flash',
      baseUrl: null,
      hasApiKey: false,
      apiKeyHint: null,
      monthlyTokenLimit: 500_000,
      autoReplyEnabled: false,
      version: 1,
      updatedByName: null,
      updatedAt: null,
    };
    const usage: MonthlyAiUsageSummaryDto = {
      month: '2026-11',
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      monthlyTokenLimit: 500_000,
      percentUsed: 0,
      quotaStatus: AiQuotaStatus.Ok,
      estimatedCostUsd: 0,
      breakdown: [],
    };

    vi.spyOn(aiSettingsApi, 'getCatalog').mockResolvedValue(CATALOG);
    vi.spyOn(aiSettingsApi, 'getConfig').mockResolvedValue(config);
    vi.spyOn(aiSettingsApi, 'getUsage').mockResolvedValue(usage);
    const updateSpy = vi.spyOn(aiSettingsApi, 'updateConfig').mockResolvedValue({
      ...config,
      mode: AiConfigMode.ByoKey,
      provider: AiProviderId.OpenAiCompatible,
      model: 'openai/gpt-oss-120b',
      baseUrl: 'https://api.groq.com/openai/v1',
      hasApiKey: true,
      apiKeyHint: '1234',
      version: 2,
    });

    const user = userEvent.setup();
    renderPage(TenantRole.Owner);

    await user.click(await screen.findByRole('tab', { name: /Bring Your Own Key/i }));
    const providerSelect = await screen.findByLabelText(/AI Provider/i);
    await user.click(providerSelect);
    await user.click(screen.getByRole('option', { name: /Open-Source \/ Custom/i }));

    await user.click(screen.getByRole('button', { name: /Groq Free \(GPT-OSS 120B\)/i }));

    expect(screen.getByPlaceholderText('https://api.groq.com/openai/v1')).toHaveValue(
      'https://api.groq.com/openai/v1',
    );
    expect(screen.getByPlaceholderText('openai/gpt-oss-120b')).toHaveValue('openai/gpt-oss-120b');

    await user.type(
      screen.getByPlaceholderText(/Paste your provider API key/i),
      'gsk_test_key_123456',
    );
    await user.click(screen.getByRole('button', { name: /Save settings/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        'ws-1',
        expect.objectContaining({
          mode: AiConfigMode.ByoKey,
          provider: AiProviderId.OpenAiCompatible,
          model: 'openai/gpt-oss-120b',
          baseUrl: 'https://api.groq.com/openai/v1',
          apiKey: 'gsk_test_key_123456',
        }),
      );
    });
  });

  it('displays human-friendly Managed AI Profile Cards and disables unavailable tier profiles', async () => {
    const config: WorkspaceAiConfigDto = {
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
    const usage: MonthlyAiUsageSummaryDto = {
      month: '2026-11',
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      monthlyTokenLimit: 500_000,
      percentUsed: 0,
      quotaStatus: AiQuotaStatus.Ok,
      estimatedCostUsd: 0,
      breakdown: [],
    };

    vi.spyOn(aiSettingsApi, 'getCatalog').mockResolvedValue(CATALOG);
    vi.spyOn(aiSettingsApi, 'getConfig').mockResolvedValue(config);
    vi.spyOn(aiSettingsApi, 'getUsage').mockResolvedValue(usage);
    const updateSpy = vi.spyOn(aiSettingsApi, 'updateConfig').mockResolvedValue({
      ...config,
      model: 'openai/gpt-oss-20b',
      version: 2,
    });

    const user = userEvent.setup();
    renderPage(TenantRole.Owner);

    const balancedProBtn = await screen.findByRole('button', { name: /Repix Pro — Balanced/i });
    expect(balancedProBtn).toBeDisabled();

    const ultraFastBtn = screen.getByRole('button', { name: /Repix Free — Ultra-Fast/i });
    expect(ultraFastBtn).toBeEnabled();
    await user.click(ultraFastBtn);
    await user.click(screen.getByRole('button', { name: /Save settings/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        'ws-1',
        expect.objectContaining({
          mode: AiConfigMode.Managed,
          provider: AiProviderId.OpenAiCompatible,
          model: 'openai/gpt-oss-20b',
        }),
      );
    });
  });

  it('shows shimmer skeleton while loading and validates invalid fields inline before calling API', async () => {
    const config: WorkspaceAiConfigDto = {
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
    const usage: MonthlyAiUsageSummaryDto = {
      month: '2026-11',
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      monthlyTokenLimit: 500_000,
      percentUsed: 0,
      quotaStatus: AiQuotaStatus.Ok,
      estimatedCostUsd: 0,
      breakdown: [],
    };

    const deferred: { resolve?: (value: AiCatalogDto) => void } = {};
    vi.spyOn(aiSettingsApi, 'getCatalog').mockReturnValue(
      new Promise<AiCatalogDto>((resolve) => {
        deferred.resolve = resolve;
      }),
    );
    vi.spyOn(aiSettingsApi, 'getConfig').mockResolvedValue(config);
    vi.spyOn(aiSettingsApi, 'getUsage').mockResolvedValue(usage);
    const testSpy = vi.spyOn(aiSettingsApi, 'testConnection');
    const updateSpy = vi.spyOn(aiSettingsApi, 'updateConfig');

    const { container } = renderPage(TenantRole.Owner);

    expect(screen.getByRole('status', { name: /Loading AI settings/i })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(container.querySelectorAll('.repix-skeleton').length).toBeGreaterThan(5);

    deferred.resolve?.(CATALOG);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: /Bring Your Own Key/i }));
    const providerSelect = await screen.findByLabelText(/AI Provider/i);
    await user.click(providerSelect);
    await user.click(screen.getByRole('option', { name: /OpenAI$/i }));

    // Test connection without API key should show inline error and NOT call backend
    await user.click(screen.getByRole('button', { name: /Test connection/i }));
    expect(testSpy).not.toHaveBeenCalled();
    expect(screen.getByText(/Enter a valid API key to enable BYO-Key mode/i)).toBeInTheDocument();

    // Quick limit preset chip + Reset changes button
    await user.click(screen.getByRole('button', { name: '1M' }));
    expect(screen.getByRole('spinbutton', { name: /Monthly token limit/i })).toHaveValue(1_000_000);
    expect(screen.getByText(/You have unsaved changes/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Reset/i }));
    expect(screen.getByRole('spinbutton', { name: /Monthly token limit/i })).toHaveValue(500_000);
    expect(updateSpy).not.toHaveBeenCalled();
  });
});
