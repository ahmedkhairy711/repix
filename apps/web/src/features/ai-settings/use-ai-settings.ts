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
};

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
    },
    [catalog],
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
    const needsKey =
      mode === AiConfigMode.ByoKey && (!savedConfig.hasApiKey || savedConfig.provider !== provider);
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
        model,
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
      setTestResult(
        await aiSettingsApi.testConnection(workspaceId, {
          mode,
          provider,
          model,
          ...(mode === AiConfigMode.ByoKey && trimmedKey.length > 0 ? { apiKey: trimmedKey } : {}),
        }),
      );
    } catch (err: unknown) {
      setFormErrorKey(mapSaveErrorKey(err));
    } finally {
      setTesting(false);
    }
  }, [apiKeyInput, canEdit, mode, model, provider, workspaceId]);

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
    handleProviderChange,
    performSave,
    handleSubmit,
    handleTestConnection,
  };
}
