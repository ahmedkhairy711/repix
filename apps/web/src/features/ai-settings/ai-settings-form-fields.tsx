import {
  AiConfigMode,
  AiProviderId,
  type AiCatalogDto,
  type WorkspaceAiConfigDto,
} from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { MESSAGING_CHANNELS_ENABLED } from '@/lib/feature-flags';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import {
  getMonthlyLimitPresets,
  type AiSettingsFieldErrors,
  type AiSettingsFieldKey,
} from './ai-settings-validation';
import { OpenSourcePresetPanel } from './open-source-preset-panel';
import { AI_PROVIDER_LABELS, type OpenSourceAiPreset } from './use-ai-settings';

interface AiByoEngineFieldsProps {
  providerId: string;
  modelId: string;
  baseUrlId: string;
  apiKeyId: string;
  mode: AiConfigMode;
  provider: AiProviderId;
  model: string;
  baseUrl: string;
  apiKeyInput: string;
  savedConfig: WorkspaceAiConfigDto;
  modelsForProvider: readonly AiCatalogDto['models'][number][];
  fieldErrors: AiSettingsFieldErrors;
  onProviderChange: (next: AiProviderId) => void;
  onModelChange: (next: string) => void;
  onBaseUrlChange: (next: string) => void;
  onApiKeyChange: (next: string) => void;
  onApplyPreset: (preset: OpenSourceAiPreset) => void;
}

export function AiByoEngineFields({
  providerId,
  modelId,
  baseUrlId,
  apiKeyId,
  mode,
  provider,
  model,
  baseUrl,
  apiKeyInput,
  savedConfig,
  modelsForProvider,
  fieldErrors,
  onProviderChange,
  onModelChange,
  onBaseUrlChange,
  onApiKeyChange,
  onApplyPreset,
}: AiByoEngineFieldsProps): ReactElement {
  const { t } = useLocale();
  const [showApiKey, setShowApiKey] = useState(false);

  const isCustomByo = provider === AiProviderId.OpenAiCompatible && mode === AiConfigMode.ByoKey;
  const hasSavedKeyForProvider = savedConfig.hasApiKey && savedConfig.provider === provider;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id={providerId} label={t('aiProviderLabel')} errorKey={null} required>
          <Listbox
            id={providerId}
            aria-label={t('aiProviderLabel')}
            value={provider}
            onChange={onProviderChange}
            options={[
              { value: AiProviderId.Gemini, label: AI_PROVIDER_LABELS.gemini },
              { value: AiProviderId.OpenAi, label: AI_PROVIDER_LABELS.openai },
              { value: AiProviderId.Anthropic, label: AI_PROVIDER_LABELS.anthropic },
              {
                value: AiProviderId.OpenAiCompatible,
                label: AI_PROVIDER_LABELS.openai_compatible,
              },
            ]}
          />
        </FormField>

        <FormField
          id={modelId}
          label={t('aiModelLabel')}
          errorKey={null}
          hint={isCustomByo ? t('aiModelCustomHint') : undefined}
          required
        >
          {isCustomByo ? (
            <Input
              id={modelId}
              dir="ltr"
              value={model}
              aria-invalid={Boolean(fieldErrors.model)}
              aria-describedby={fieldErrors.model ? `${modelId}-error` : undefined}
              onChange={(event) => onModelChange(event.target.value)}
              placeholder="openai/gpt-oss-120b"
            />
          ) : (
            <Listbox
              id={modelId}
              aria-label={t('aiModelLabel')}
              value={model}
              onChange={onModelChange}
              options={modelsForProvider.map((entry) => ({
                value: entry.model,
                label: entry.displayName,
                description:
                  entry.inputUsdPerMillion === 0 && entry.outputUsdPerMillion === 0
                    ? 'Free / $0'
                    : `$${entry.inputUsdPerMillion} / $${entry.outputUsdPerMillion} per 1M`,
              }))}
            />
          )}
          {fieldErrors.model ? (
            <p id={`${modelId}-error`} role="alert" className="mt-1 text-xs font-medium text-error">
              {t(fieldErrors.model)}
            </p>
          ) : null}
        </FormField>
      </div>

      {isCustomByo ? (
        <OpenSourcePresetPanel
          baseUrlId={baseUrlId}
          baseUrl={baseUrl}
          model={model}
          baseUrlError={fieldErrors.baseUrl ? t(fieldErrors.baseUrl) : null}
          onBaseUrlChange={onBaseUrlChange}
          onApplyPreset={onApplyPreset}
        />
      ) : null}

      {mode === AiConfigMode.ByoKey ? (
        <FormField
          id={apiKeyId}
          label={t('aiApiKeyLabel')}
          errorKey={null}
          hint={
            provider === AiProviderId.OpenAiCompatible
              ? t('aiApiKeyOptionalHint')
              : t('aiApiKeyHint')
          }
          required={provider !== AiProviderId.OpenAiCompatible && !hasSavedKeyForProvider}
        >
          <div className="space-y-2">
            {hasSavedKeyForProvider ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="success">{t('aiApiKeySavedBadge')}</Badge>
                <span dir="ltr" className="font-mono">
                  ••••{savedConfig.apiKeyHint ?? ''}
                </span>
              </div>
            ) : null}
            <div className="relative flex items-center">
              <Input
                id={apiKeyId}
                type={showApiKey ? 'text' : 'password'}
                dir={apiKeyInput ? 'ltr' : undefined}
                autoComplete="off"
                value={apiKeyInput}
                aria-invalid={Boolean(fieldErrors.apiKey)}
                aria-describedby={fieldErrors.apiKey ? `${apiKeyId}-error` : undefined}
                className="pe-16"
                onChange={(event) => onApiKeyChange(event.target.value)}
                placeholder={
                  hasSavedKeyForProvider
                    ? t('aiApiKeyRotatePlaceholder')
                    : t('aiApiKeyNewPlaceholder')
                }
              />
              {apiKeyInput.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowApiKey((prev) => !prev)}
                  className="absolute end-2.5 cursor-pointer rounded-xs px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {showApiKey ? t('aiHideKeyLabel') : t('aiShowKeyLabel')}
                </button>
              ) : null}
            </div>
            {fieldErrors.apiKey ? (
              <p id={`${apiKeyId}-error`} role="alert" className="text-xs font-medium text-error">
                {t(fieldErrors.apiKey)}
              </p>
            ) : null}
          </div>
        </FormField>
      ) : null}
    </div>
  );
}

interface AiBudgetFieldsProps {
  limitId: string;
  autoReplyId: string;
  monthlyLimitInput: string;
  maxLimit: number;
  autoReplyEnabled: boolean;
  fieldErrors: AiSettingsFieldErrors;
  onMonthlyLimitChange: (next: string) => void;
  onAutoReplyChange: (next: boolean) => void;
  onClearError: (field: AiSettingsFieldKey) => void;
}

export function AiBudgetFields({
  limitId,
  autoReplyId,
  monthlyLimitInput,
  maxLimit,
  autoReplyEnabled,
  fieldErrors,
  onMonthlyLimitChange,
  onAutoReplyChange,
  onClearError,
}: AiBudgetFieldsProps): ReactElement {
  const { t, locale } = useLocale();
  const numberFmt = new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US');
  const presets = getMonthlyLimitPresets(maxLimit);
  const parsedCurrent = Number(monthlyLimitInput);
  const formattedPreview =
    Number.isInteger(parsedCurrent) && parsedCurrent > 0
      ? `${numberFmt.format(parsedCurrent)} ${t('aiTokensUnit')}`
      : null;

  return (
    <div className="space-y-4">
      <FormField
        id={limitId}
        label={t('aiMonthlyLimitLabel')}
        errorKey={null}
        hint={t('aiMonthlyLimitHint').replace('{max}', numberFmt.format(maxLimit))}
        required
      >
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              id={limitId}
              type="number"
              dir="ltr"
              min={1}
              max={maxLimit}
              value={monthlyLimitInput}
              aria-invalid={Boolean(fieldErrors.monthlyLimit)}
              aria-describedby={fieldErrors.monthlyLimit ? `${limitId}-error` : undefined}
              className="max-w-xs"
              onChange={(event) => {
                onMonthlyLimitChange(event.target.value);
                onClearError('monthlyLimit');
              }}
            />
            {formattedPreview ? (
              <span className="text-xs font-medium tabular-nums text-muted-foreground">
                {formattedPreview}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">{t('aiLimitPresetsLabel')}</span>
            {presets.map((preset) => {
              const isSelected = parsedCurrent === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    onMonthlyLimitChange(String(preset.value));
                    onClearError('monthlyLimit');
                  }}
                  className={cn(
                    'cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums transition-colors',
                    isSelected
                      ? 'border-primary bg-primary/12 text-primary'
                      : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground',
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {fieldErrors.monthlyLimit ? (
            <p id={`${limitId}-error`} role="alert" className="text-xs font-medium text-error">
              {t(fieldErrors.monthlyLimit)}
            </p>
          ) : null}
        </div>
      </FormField>

      {MESSAGING_CHANNELS_ENABLED ? (
        <div className="flex items-start justify-between gap-4 rounded-sm border border-border bg-muted/30 p-4">
          <div className="space-y-1">
            <label
              htmlFor={autoReplyId}
              className="block cursor-pointer text-sm font-medium text-foreground"
            >
              {t('aiAutoReplyLabel')}
            </label>
            <p className="text-xs leading-relaxed text-muted-foreground">{t('aiAutoReplyDesc')}</p>
          </div>
          <input
            id={autoReplyId}
            type="checkbox"
            checked={autoReplyEnabled}
            onChange={(event) => onAutoReplyChange(event.target.checked)}
            className="mt-0.5 size-4 shrink-0 cursor-pointer accent-primary"
          />
        </div>
      ) : null}
    </div>
  );
}
