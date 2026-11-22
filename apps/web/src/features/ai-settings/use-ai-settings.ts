import { AI_DEFAULT_MODEL, AiConfigMode, AiProviderId } from '@repix/contracts';
import type {
  AiCatalogDto,
  AiConnectionTestResultDto,
  AiManagedProfileDto,
  MonthlyAiUsageSummaryDto,
  WorkspaceAiConfigDto,
} from '@repix/contracts';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { aiSettingsApi } from './ai-settings-api';
import {
  AI_PROVIDER_LABELS,
  mapSaveErrorKey,
  OPEN_SOURCE_AI_PRESETS,
  type OpenSourceAiPreset,
} from './ai-settings-constants';
import {
  hasAiSettingsChanges,
  validateAiSettingsForm,
  type AiSettingsFieldErrors,
  type AiSettingsFieldKey,
} from './ai-settings-validation';

export { AI_PROVIDER_LABELS, OPEN_SOURCE_AI_PRESETS, type OpenSourceAiPreset };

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
  const [fieldErrors, setFieldErrors] = useState<AiSettingsFieldErrors>({});
  const [conflictDetected, setConflictDetected] = useState(false);
  const [testResult, setTestResult] = useState<AiConnectionTestResultDto | null>(null);

  const hydrateFormFromConfig = useCallback((cfg: WorkspaceAiConfigDto): void => {
    setMode(cfg.mode);
    setProvider(cfg.provider);
    setModel(cfg.model);
    setBaseUrl(cfg.baseUrl ?? '');
    setMonthlyLimitInput(String(cfg.monthlyTokenLimit));
    setAutoReplyEnabled(cfg.autoReplyEnabled);
    setApiKeyInput('');
    setFieldErrors({});
    setFormErrorKey(null);
    setSaveSuccess(false);
    setTestResult(null);
  }, []);

  const applySnapshot = useCallback(
    (cat: AiCatalogDto, cfg: WorkspaceAiConfigDto, usg: MonthlyAiUsageSummaryDto): void => {
      setCatalog(cat);
      setSavedConfig(cfg);
      setUsage(usg);
      hydrateFormFromConfig(cfg);
      setLoadError(null);
      setLoading(false);
    },
    [hydrateFormFromConfig],
  );

  const clearFieldError = useCallback((field: AiSettingsFieldKey): void => {
    setFieldErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setFormErrorKey(null);
  }, []);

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

  const hasUnsavedChanges = useMemo(
    () =>
      hasAiSettingsChanges(
        { mode, provider, model, baseUrl, apiKeyInput, monthlyLimitInput, autoReplyEnabled },
        savedConfig,
      ),
    [apiKeyInput, autoReplyEnabled, baseUrl, mode, model, monthlyLimitInput, provider, savedConfig],
  );

  const resetChanges = useCallback((): void => {
    if (savedConfig) {
      hydrateFormFromConfig(savedConfig);
    }
  }, [hydrateFormFromConfig, savedConfig]);

  const handleProviderChange = useCallback(
    (nextProvider: AiProviderId): void => {
      setProvider(nextProvider);
      setSaveSuccess(false);
      setTestResult(null);
      setFormErrorKey(null);
      setFieldErrors({});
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
    setFieldErrors({});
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
    setFieldErrors({});
  }, []);

  const handleModeChange = useCallback(
    (nextMode: AiConfigMode): void => {
      setMode(nextMode);
      setSaveSuccess(false);
      setTestResult(null);
      setFormErrorKey(null);
      setFieldErrors({});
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
    const validation = validateAiSettingsForm(
      { mode, provider, model, baseUrl, apiKeyInput, monthlyLimitInput, autoReplyEnabled },
      { savedConfig, maxLimit, checkMonthlyLimit: true },
    );
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      setFormErrorKey('aiValidationFixFields');
      return;
    }

    const trimmedKey = apiKeyInput.trim();
    const trimmedBaseUrl = baseUrl.trim();
    const isCustomProvider = provider === AiProviderId.OpenAiCompatible;

    setSaving(true);
    setFormErrorKey(null);
    setFieldErrors({});
    setSaveSuccess(false);
    setConflictDetected(false);
    try {
      const updated = await aiSettingsApi.updateConfig(workspaceId, {
        mode,
        provider,
        model: model.trim(),
        ...(isCustomProvider && mode === AiConfigMode.ByoKey ? { baseUrl: trimmedBaseUrl } : {}),
        ...(mode === AiConfigMode.ByoKey && trimmedKey.length > 0 ? { apiKey: trimmedKey } : {}),
        monthlyTokenLimit: validation.parsedLimit,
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
      const validation = validateAiSettingsForm(
        { mode, provider, model, baseUrl, apiKeyInput, monthlyLimitInput, autoReplyEnabled },
        { savedConfig, maxLimit, checkMonthlyLimit: true },
      );
      if (!validation.ok) {
        setFieldErrors(validation.fieldErrors);
        setFormErrorKey('aiValidationFixFields');
        return;
      }
      if (savedConfig.mode === AiConfigMode.ByoKey && mode === AiConfigMode.Managed) {
        setConfirmRemoveKeyOpen(true);
        return;
      }
      void performSave();
    },
    [
      apiKeyInput,
      autoReplyEnabled,
      baseUrl,
      canEdit,
      maxLimit,
      mode,
      model,
      monthlyLimitInput,
      performSave,
      provider,
      savedConfig,
    ],
  );

  const handleTestConnection = useCallback(async (): Promise<void> => {
    if (!workspaceId || !canEdit || !savedConfig) {
      return;
    }
    const validation = validateAiSettingsForm(
      { mode, provider, model, baseUrl, apiKeyInput, monthlyLimitInput, autoReplyEnabled },
      { savedConfig, maxLimit, checkMonthlyLimit: false },
    );
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      setFormErrorKey('aiValidationFixFields');
      setTestResult(null);
      return;
    }

    setTesting(true);
    setFormErrorKey(null);
    setFieldErrors({});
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
  }, [
    apiKeyInput,
    autoReplyEnabled,
    baseUrl,
    canEdit,
    maxLimit,
    mode,
    model,
    monthlyLimitInput,
    provider,
    savedConfig,
    workspaceId,
  ]);

  return {
    loading,
    loadError,
    catalog,
    savedConfig,
    usage,
    mode,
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
    fieldErrors,
    clearFieldError,
    conflictDetected,
    testResult,
    setTestResult,
    modelsForProvider,
    maxLimit,
    hasUnsavedChanges,
    resetChanges,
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
