import { AiConfigMode, AiProviderId, TenantRole } from '@repix/contracts';
import { useId, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField } from '@/components/ui/form-field';
import { BoltIcon, CpuBoltIcon, RestartIcon, ShieldUserIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/features/auth/auth-provider';
import { MESSAGING_CHANNELS_ENABLED } from '@/lib/feature-flags';
import { useLocale } from '@/lib/i18n/locale-provider';
import { AiUsageCard } from './ai-usage-card';
import { ManagedProfileSelector } from './managed-profile-selector';
import { OpenSourcePresetPanel } from './open-source-preset-panel';
import { AI_PROVIDER_LABELS, useAiSettings } from './use-ai-settings';

export function AiSettingsPage(): ReactElement {
  const { session } = useAuth();
  const { t } = useLocale();
  const workspace = session?.activeWorkspace ?? null;
  const canEdit = workspace?.role === TenantRole.Owner || workspace?.role === TenantRole.Admin;

  const providerId = useId();
  const modelId = useId();
  const baseUrlId = useId();
  const apiKeyId = useId();
  const limitId = useId();
  const autoReplyId = useId();

  const state = useAiSettings(workspace?.id ?? null, canEdit);

  if (state.loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3">
        <Spinner />
        <span className="text-sm text-muted-foreground">{t('aiLoading')}</span>
      </div>
    );
  }

  if (state.loadError || !state.catalog || !state.savedConfig || !state.usage) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
        <Alert variant="error">{state.loadError ?? t('aiErrorLoadFailed')}</Alert>
        <Button type="button" variant="outline" onClick={state.triggerReload}>
          <RestartIcon aria-hidden="true" className="size-4" />
          <span>{t('aiRetry')}</span>
        </Button>
      </div>
    );
  }

  const { savedConfig, usage } = state;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 text-start sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
            <CpuBoltIcon aria-hidden="true" className="size-6 text-primary" />
            <span>{t('aiSettingsTitle')}</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('aiSettingsSubtitle')}</p>
        </div>
        {!canEdit ? (
          <Badge variant="outline">
            <ShieldUserIcon aria-hidden="true" className="size-3.5" />
            <span>{t('aiReadOnlyBadge')}</span>
          </Badge>
        ) : null}
      </header>

      <AiUsageCard usage={usage} />

      <Card className="border-primary/25 bg-primary/5 p-4">
        <div className="flex items-start gap-3">
          <BoltIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-foreground">
              {t('aiHybridSolverBannerTitle')}
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t('aiHybridSolverBannerDesc')}
            </p>
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <CardHeader className="p-0">
          <CardTitle className="text-base">{t('aiProviderConfigTitle')}</CardTitle>
          <CardDescription className="mt-1">{t('aiProviderConfigDesc')}</CardDescription>
        </CardHeader>

        {!canEdit ? (
          <dl
            className={
              MESSAGING_CHANNELS_ENABLED
                ? 'mt-5 grid grid-cols-1 gap-4 sm:grid-cols-4'
                : 'mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3'
            }
          >
            <div className="rounded-sm border border-border bg-muted/40 p-3">
              <dt className="text-xs text-muted-foreground">{t('aiModeLabel')}</dt>
              <dd className="mt-1 text-sm font-medium text-foreground">
                {savedConfig.mode === AiConfigMode.ByoKey ? t('aiModeByoKey') : t('aiModeManaged')}
              </dd>
            </div>
            <div className="rounded-sm border border-border bg-muted/40 p-3">
              <dt className="text-xs text-muted-foreground">{t('aiProviderLabel')}</dt>
              <dd className="mt-1 text-sm font-medium text-foreground">
                {AI_PROVIDER_LABELS[savedConfig.provider]}
              </dd>
            </div>
            <div className="rounded-sm border border-border bg-muted/40 p-3">
              <dt className="text-xs text-muted-foreground">{t('aiModelLabel')}</dt>
              <dd className="mt-1 text-sm font-medium text-foreground">{savedConfig.model}</dd>
            </div>
            {MESSAGING_CHANNELS_ENABLED ? (
              <div className="rounded-sm border border-border bg-muted/40 p-3">
                <dt className="text-xs text-muted-foreground">{t('aiAutoReplyLabel')}</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">
                  {savedConfig.autoReplyEnabled
                    ? t('aiAutoReplyEnabledStatus')
                    : t('aiAutoReplyDisabledStatus')}
                </dd>
              </div>
            ) : null}
          </dl>
        ) : (
          <form onSubmit={state.handleSubmit} className="mt-5 space-y-5">
            {state.formErrorKey ? (
              <Alert variant="error">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{t(state.formErrorKey)}</span>
                  {state.conflictDetected ? (
                    <Button type="button" size="sm" variant="outline" onClick={state.triggerReload}>
                      {t('aiReloadLatest')}
                    </Button>
                  ) : null}
                </div>
              </Alert>
            ) : null}

            {state.saveSuccess ? <Alert variant="success">{t('aiConfigSaved')}</Alert> : null}

            {state.testResult ? (
              <Alert variant={state.testResult.ok ? 'success' : 'error'}>
                {state.testResult.ok
                  ? t('aiTestConnectionSuccess').replace(
                      '{latencyMs}',
                      String(state.testResult.latencyMs),
                    )
                  : t('aiTestConnectionFailed').replace(
                      '{code}',
                      state.testResult.errorCode ?? state.testResult.outcome,
                    )}
              </Alert>
            ) : null}

            <div className="space-y-2">
              <span className="block text-sm font-medium text-foreground">{t('aiModeLabel')}</span>
              <SegmentedTabs
                label={t('aiModeLabel')}
                value={state.mode}
                onChange={state.handleModeChange}
                options={[
                  { value: AiConfigMode.Managed, label: t('aiModeManaged') },
                  { value: AiConfigMode.ByoKey, label: t('aiModeByoKey') },
                ]}
              />
              {state.mode === AiConfigMode.Managed ? (
                <p className="text-xs text-muted-foreground">{t('aiManagedReadyHint')}</p>
              ) : null}
            </div>

            {state.mode === AiConfigMode.Managed && state.catalog.managedProfiles.length > 0 ? (
              <ManagedProfileSelector
                profiles={state.catalog.managedProfiles}
                selectedProvider={state.provider}
                selectedModel={state.model}
                onSelect={state.applyManagedProfile}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField id={providerId} label={t('aiProviderLabel')} errorKey={null} required>
                  <Listbox
                    id={providerId}
                    aria-label={t('aiProviderLabel')}
                    value={state.provider}
                    onChange={state.handleProviderChange}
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
                  hint={
                    state.provider === AiProviderId.OpenAiCompatible &&
                    state.mode === AiConfigMode.ByoKey
                      ? t('aiModelCustomHint')
                      : undefined
                  }
                  required
                >
                  {state.provider === AiProviderId.OpenAiCompatible &&
                  state.mode === AiConfigMode.ByoKey ? (
                    <Input
                      id={modelId}
                      dir="ltr"
                      value={state.model}
                      onChange={(event) => {
                        state.setModel(event.target.value);
                        state.setSaveSuccess(false);
                        state.setTestResult(null);
                      }}
                      placeholder="openai/gpt-oss-120b"
                    />
                  ) : (
                    <Listbox
                      id={modelId}
                      aria-label={t('aiModelLabel')}
                      value={state.model}
                      onChange={(nextModel) => {
                        state.setModel(nextModel);
                        state.setSaveSuccess(false);
                        state.setTestResult(null);
                      }}
                      options={state.modelsForProvider.map((entry) => ({
                        value: entry.model,
                        label: entry.displayName,
                        description:
                          entry.inputUsdPerMillion === 0 && entry.outputUsdPerMillion === 0
                            ? 'Free / $0'
                            : `$${entry.inputUsdPerMillion} / $${entry.outputUsdPerMillion} per 1M`,
                      }))}
                    />
                  )}
                </FormField>
              </div>
            )}

            {state.provider === AiProviderId.OpenAiCompatible &&
            state.mode === AiConfigMode.ByoKey ? (
              <OpenSourcePresetPanel
                baseUrlId={baseUrlId}
                baseUrl={state.baseUrl}
                model={state.model}
                baseUrlError={
                  state.formErrorKey === 'aiErrorInvalidBaseUrl' ||
                  state.formErrorKey === 'aiErrorBaseUrlProtocol'
                    ? t(state.formErrorKey)
                    : null
                }
                onBaseUrlChange={(nextVal) => {
                  state.setBaseUrl(nextVal);
                  state.setSaveSuccess(false);
                  state.setTestResult(null);
                  state.setFormErrorKey(null);
                }}
                onApplyPreset={state.applyOpenSourcePreset}
              />
            ) : null}

            {state.mode === AiConfigMode.ByoKey ? (
              <FormField
                id={apiKeyId}
                label={t('aiApiKeyLabel')}
                errorKey={null}
                hint={
                  state.provider === AiProviderId.OpenAiCompatible
                    ? t('aiApiKeyOptionalHint')
                    : t('aiApiKeyHint')
                }
                required={
                  state.provider !== AiProviderId.OpenAiCompatible &&
                  (!savedConfig.hasApiKey || savedConfig.provider !== state.provider)
                }
              >
                <div className="space-y-2">
                  {savedConfig.hasApiKey && savedConfig.provider === state.provider ? (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="success">{t('aiApiKeySavedBadge')}</Badge>
                      <span dir="ltr" className="font-mono">
                        ••••{savedConfig.apiKeyHint ?? ''}
                      </span>
                    </div>
                  ) : null}
                  <Input
                    id={apiKeyId}
                    type="password"
                    dir={state.apiKeyInput ? 'ltr' : undefined}
                    autoComplete="off"
                    value={state.apiKeyInput}
                    onChange={(event) => {
                      state.setApiKeyInput(event.target.value);
                      state.setSaveSuccess(false);
                      state.setFormErrorKey(null);
                    }}
                    placeholder={
                      savedConfig.hasApiKey && savedConfig.provider === state.provider
                        ? t('aiApiKeyRotatePlaceholder')
                        : t('aiApiKeyNewPlaceholder')
                    }
                  />
                </div>
              </FormField>
            ) : null}

            <FormField
              id={limitId}
              label={t('aiMonthlyLimitLabel')}
              errorKey={null}
              hint={t('aiMonthlyLimitHint').replace('{max}', state.maxLimit.toLocaleString())}
              required
            >
              <Input
                id={limitId}
                type="number"
                dir="ltr"
                min={1}
                max={state.maxLimit}
                value={state.monthlyLimitInput}
                onChange={(event) => {
                  state.setMonthlyLimitInput(event.target.value);
                  state.setSaveSuccess(false);
                  state.setFormErrorKey(null);
                }}
              />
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
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t('aiAutoReplyDesc')}
                  </p>
                </div>
                <input
                  id={autoReplyId}
                  type="checkbox"
                  checked={state.autoReplyEnabled}
                  onChange={(event) => {
                    state.setAutoReplyEnabled(event.target.checked);
                    state.setSaveSuccess(false);
                    state.setFormErrorKey(null);
                  }}
                  className="mt-0.5 size-4 shrink-0 cursor-pointer accent-primary"
                />
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={state.testing || state.saving}
                onClick={() => void state.handleTestConnection()}
              >
                {state.testing ? <Spinner /> : <BoltIcon aria-hidden="true" className="size-4" />}
                <span>{t('aiTestConnectionButton')}</span>
              </Button>
              <Button type="submit" disabled={state.saving || state.testing}>
                {state.saving ? <Spinner /> : null}
                <span>{t('aiSaveConfigButton')}</span>
              </Button>
            </div>
          </form>
        )}
      </Card>

      <ConfirmDialog
        open={state.confirmRemoveKeyOpen}
        title={t('aiSwitchToManagedTitle')}
        description={t('aiSwitchToManagedDesc')}
        confirmLabel={t('aiSwitchToManagedConfirm')}
        cancelLabel={t('aiCancel')}
        busy={state.saving}
        onConfirm={() => void state.performSave()}
        onCancel={() => state.setConfirmRemoveKeyOpen(false)}
      />
    </div>
  );
}
