import {
  AI_API_KEY_MIN_LENGTH,
  AI_DEFAULT_MODEL,
  AiConfigMode,
  AiProviderId,
  AuthErrorCode,
} from '@repix/contracts';
import type {
  AiCatalogDto,
  AiConnectionTestResultDto,
  AiManagedProfileDto,
  MonthlyAiUsageSummaryDto,
  WorkspaceAiConfigDto,
} from '@repix/contracts';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiClientError } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { aiSettingsApi } from './ai-settings-api';

export const AI_PROVIDER_LABELS: Record<AiProviderId, string> = {
  gemini: 'Google Gemini',
  openai: 'OpenAI',
  anthropic: 'Anthropic Claude',
  openai_compatible: 'Open-Source / Custom (Groq, Ollama, vLLM)',
};

export interface OpenSourceAiPreset {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
}

export const OPEN_SOURCE_AI_PRESETS: readonly OpenSourceAiPreset[] = [
  {
    id: 'groq-120b',
    label: 'Groq Free (GPT-OSS 120B)',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'openai/gpt-oss-120b',
  },
  {
    id: 'groq-20b',
    label: 'Groq Ultra-Fast (GPT-OSS 20B)',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'openai/gpt-oss-20b',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (Qwen 2.5 72B)',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'qwen/qwen-2.5-72b-instruct',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek V3',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    id: 'ollama',
    label: 'Ollama / vLLM (Self-Hosted)',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:14b',
  },
];

function isHostedOpenSourceEndpoint(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('api.groq.com') ||
    lower.includes('openrouter.ai') ||
    lower.includes('api.deepseek.com') ||
    lower.includes('api.together.xyz')
  );
}

function isValidHttpUrl(url: string): boolean {
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(url);
}

function mapSaveErrorKey(error: unknown): MessageKey {
  if (error instanceof ApiClientError) {
    switch (error.code) {
      case AuthErrorCode.AiConfigVersionConflict:
        return 'aiErrorVersionConflict';
      case AuthErrorCode.AiApiKeyRequired:
        return 'aiErrorApiKeyRequired';
      case AuthErrorCode.AiModelProviderMismatch:
        return 'aiErrorModelMismatch';
      case AuthErrorCode.AiProviderNotConfigured:
        return 'aiErrorProviderNotConfigured';
      case AuthErrorCode.RateLimited:
        return 'aiErrorRateLimited';
      default:
        return 'aiErrorSaveFailed';
    }
  }
  return 'aiErrorSaveFailed';
}

export function useAiSettings(workspaceId: string | null, canEdit: boolean) {
  const { t } = useLocale();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<AiCatalogDto | null>(null);
  const [savedConfig, setSavedConfig] = useState<WorkspaceAiConfigDto | null>(null);
  const [usage, setUsage] = useState<MonthlyAiUsageSummaryDto | null>(null);

  const [mode, setMode] = useState<AiConfigMode>(AiConfigMode.Managed);
  const [provider, setProvider] = useState<AiProviderId>(AiProviderId.Gemini);
  const [model, setModel] = useState<string>(AI_DEFAULT_MODEL);
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [monthlyLimitInput, setMonthlyLimitInput] = useState('500000');
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(false);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [confirmRemoveKeyOpen, setConfirmRemoveKeyOpen] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [formErrorKey, setFormErrorKey] = useState<MessageKey | null>(null);
  const [conflictDetected, setConflictDetected] = useState(false);
  const [testResult, setTestResult] = useState<AiConnectionTestResultDto | null>(null);

  const applySnapshot = useCallback(
    (cat: AiCatalogDto, cfg: WorkspaceAiConfigDto, usg: MonthlyAiUsageSummaryDto): void => {
      setCatalog(cat);
      setSavedConfig(cfg);
      setUsage(usg);
      setMode(cfg.mode);
      setProvider(cfg.provider);
      setModel(cfg.model);
      setBaseUrl(cfg.baseUrl ?? '');
      setMonthlyLimitInput(String(cfg.monthlyTokenLimit));
      setAutoReplyEnabled(cfg.autoReplyEnabled);
      setApiKeyInput('');
      setLoadError(null);
      setLoading(false);
    },
    [],
  );

  const triggerReload = useCallback(() => {
    if (!workspaceId) {
      return;
    }
    const wsId = workspaceId;
    setLoading(true);
    setLoadError(null);
    setConflictDetected(false);
    async function run(): Promise<void> {
      try {
        const [cat, cfg, usg] = await Promise.all([
          aiSettingsApi.getCatalog(wsId),
          aiSettingsApi.getConfig(wsId),
          aiSettingsApi.getUsage(wsId),
        ]);
        applySnapshot(cat, cfg, usg);
      } catch (err: unknown) {
        setLoadError(err instanceof Error ? err.message : t('aiErrorLoadFailed'));
        setLoading(false);
      }
    }
    void run();
  }, [workspaceId, applySnapshot, t]);

  useEffect(() => {
    if (!workspaceId) {
      return undefined;
    }
    const wsId = workspaceId;
    const controller = new AbortController();
    async function run(): Promise<void> {
      try {
        const [cat, cfg, usg] = await Promise.all([
          aiSettingsApi.getCatalog(wsId, controller.signal),
          aiSettingsApi.getConfig(wsId, controller.signal),
          aiSettingsApi.getUsage(wsId, undefined, controller.signal),
        ]);
        if (!controller.signal.aborted) {
          applySnapshot(cat, cfg, usg);
        }
      } catch (err: unknown) {
        if (!controller.signal.aborted) {
          setLoadError(err instanceof Error ? err.message : t('aiErrorLoadFailed'));
          setLoading(false);
        }
      }
    }
    void run();
    return () => controller.abort();
  }, [workspaceId, applySnapshot, t]);

  const modelsForProvider = useMemo(
    () => (catalog ? catalog.models.filter((entry) => entry.provider === provider) : []),
    [catalog, provider],
  );

  const maxLimit =
    mode === AiConfigMode.ByoKey
      ? (catalog?.byoMaxMonthlyTokenLimit ?? 50_000_000)
      : (catalog?.managedMaxMonthlyTokenLimit ?? 5_000_000);

  const handleProviderChange = useCallback(
    (nextProvider: AiProviderId): void => {
      setProvider(nextProvider);
      setSaveSuccess(false);
      setTestResult(null);
      setFormErrorKey(null);
      const firstModel = catalog?.models.find((entry) => entry.provider === nextProvider);
      if (firstModel) {
        setModel(firstModel.model);
      }
      if (
        nextProvider === AiProviderId.OpenAiCompatible &&
        mode === AiConfigMode.ByoKey &&
        !baseUrl
      ) {
        setBaseUrl(OPEN_SOURCE_AI_PRESETS[0]?.baseUrl ?? '');
      }
    },
    [baseUrl, catalog, mode],
  );

  const applyOpenSourcePreset = useCallback((preset: OpenSourceAiPreset): void => {
    setMode(AiConfigMode.ByoKey);
    setProvider(AiProviderId.OpenAiCompatible);
    setBaseUrl(preset.baseUrl);
    setModel(preset.model);
    setSaveSuccess(false);
    setTestResult(null);
    setFormErrorKey(null);
  }, []);

  const applyManagedProfile = useCallback((profile: AiManagedProfileDto): void => {
    if (!profile.available) {
      return;
    }
    setMode(AiConfigMode.Managed);
    setProvider(profile.provider);
    setModel(profile.model);
    setSaveSuccess(false);
    setTestResult(null);
    setFormErrorKey(null);
  }, []);

  const handleModeChange = useCallback(
    (nextMode: AiConfigMode): void => {
      setMode(nextMode);
      setSaveSuccess(false);
      setTestResult(null);
      setFormErrorKey(null);
      if (nextMode === AiConfigMode.Managed && catalog?.managedProfiles.length) {
        const currentMatch = catalog.managedProfiles.find(
          (entry) => entry.available && entry.provider === provider && entry.model === model,
        );
        if (!currentMatch) {
          const fallback =
            catalog.managedProfiles.find((entry) => entry.available && entry.recommended) ??
            catalog.managedProfiles.find((entry) => entry.available);
          if (fallback) {
            setProvider(fallback.provider);
            setModel(fallback.model);
          }
        }
      }
    },
    [catalog, model, provider],
  );

  const performSave = useCallback(async (): Promise<void> => {
    if (!workspaceId || !savedConfig) {
      return;
    }
    const parsedLimit = Number(monthlyLimitInput);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > maxLimit) {
      setFormErrorKey('aiErrorInvalidLimit');
      return;
    }

    const trimmedKey = apiKeyInput.trim();
    const trimmedBaseUrl = baseUrl.trim();
    const isCustomProvider = provider === AiProviderId.OpenAiCompatible;
    if (isCustomProvider && mode === AiConfigMode.ByoKey) {
      if (trimmedBaseUrl.length === 0) {
        setFormErrorKey('aiErrorInvalidBaseUrl');
        return;
      }
      if (!isValidHttpUrl(trimmedBaseUrl)) {
        setFormErrorKey('aiErrorBaseUrlProtocol');
        return;
      }
    }
    const requiresHostedKey =
      isCustomProvider &&
      mode === AiConfigMode.ByoKey &&
      isHostedOpenSourceEndpoint(trimmedBaseUrl) &&
      (!savedConfig.hasApiKey || savedConfig.provider !== provider);
    if (requiresHostedKey && trimmedKey.length < AI_API_KEY_MIN_LENGTH) {
      setFormErrorKey('aiErrorCloudKeyRequired');
      return;
    }
    const needsKey =
      mode === AiConfigMode.ByoKey &&
      !isCustomProvider &&
      (!savedConfig.hasApiKey || savedConfig.provider !== provider);
    if (needsKey && trimmedKey.length < AI_API_KEY_MIN_LENGTH) {
      setFormErrorKey('aiErrorApiKeyRequired');
      return;
    }

    setSaving(true);
    setFormErrorKey(null);
    setSaveSuccess(false);
    setConflictDetected(false);
    try {
      const updated = await aiSettingsApi.updateConfig(workspaceId, {
        mode,
        provider,
        model: model.trim(),
        ...(isCustomProvider && mode === AiConfigMode.ByoKey ? { baseUrl: trimmedBaseUrl } : {}),
        ...(mode === AiConfigMode.ByoKey && trimmedKey.length > 0 ? { apiKey: trimmedKey } : {}),
        monthlyTokenLimit: parsedLimit,
        autoReplyEnabled,
        expectedVersion: savedConfig.version,
      });
      setSavedConfig(updated);
      setApiKeyInput('');
      setSaveSuccess(true);
      setUsage(await aiSettingsApi.getUsage(workspaceId));
    } catch (err: unknown) {
      const key = mapSaveErrorKey(err);
      setFormErrorKey(key);
      if (key === 'aiErrorVersionConflict') {
        setConflictDetected(true);
      }
    } finally {
      setSaving(false);
      setConfirmRemoveKeyOpen(false);
    }
  }, [
    apiKeyInput,
    autoReplyEnabled,
    baseUrl,
    maxLimit,
    mode,
    model,
    monthlyLimitInput,
    provider,
    savedConfig,
    workspaceId,
  ]);

  const handleSubmit = useCallback(
    (event: FormEvent): void => {
      event.preventDefault();
      if (!canEdit || !savedConfig) {
        return;
      }
      if (savedConfig.mode === AiConfigMode.ByoKey && mode === AiConfigMode.Managed) {
        setConfirmRemoveKeyOpen(true);
        return;
      }
      void performSave();
    },
    [canEdit, mode, performSave, savedConfig],
  );

  const handleTestConnection = useCallback(async (): Promise<void> => {
    if (!workspaceId || !canEdit) {
      return;
    }
    setTesting(true);
    setFormErrorKey(null);
    setTestResult(null);
    try {
      const trimmedKey = apiKeyInput.trim();
      const trimmedBaseUrl = baseUrl.trim();
      setTestResult(
        await aiSettingsApi.testConnection(workspaceId, {
          mode,
          provider,
          model: model.trim(),
          ...(provider === AiProviderId.OpenAiCompatible && trimmedBaseUrl.length > 0
            ? { baseUrl: trimmedBaseUrl }
            : {}),
          ...(mode === AiConfigMode.ByoKey && trimmedKey.length > 0 ? { apiKey: trimmedKey } : {}),
        }),
      );
    } catch (err: unknown) {
      setFormErrorKey(mapSaveErrorKey(err));
    } finally {
      setTesting(false);
    }
  }, [apiKeyInput, baseUrl, canEdit, mode, model, provider, workspaceId]);

  return {
    loading,
    loadError,
    catalog,
    savedConfig,
    usage,
    mode,
    setMode,
    provider,
    model,
    setModel,
    baseUrl,
    setBaseUrl,
    apiKeyInput,
    setApiKeyInput,
    monthlyLimitInput,
    setMonthlyLimitInput,
    autoReplyEnabled,
    setAutoReplyEnabled,
    saving,
    testing,
    confirmRemoveKeyOpen,
    setConfirmRemoveKeyOpen,
    saveSuccess,
    setSaveSuccess,
    formErrorKey,
    setFormErrorKey,
    conflictDetected,
    testResult,
    setTestResult,
    modelsForProvider,
    maxLimit,
    triggerReload,
    handleModeChange,
    handleProviderChange,
    applyManagedProfile,
    applyOpenSourcePreset,
    performSave,
    handleSubmit,
    handleTestConnection,
  };
}
