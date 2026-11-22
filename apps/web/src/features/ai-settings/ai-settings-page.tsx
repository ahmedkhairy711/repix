import { AiConfigMode, TenantRole } from '@repix/contracts';
import { useId, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  BoltIcon,
  CheckCircleIcon,
  CpuBoltIcon,
  RestartIcon,
  ShieldUserIcon,
} from '@/components/ui/icons';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/features/auth/auth-provider';
import { MESSAGING_CHANNELS_ENABLED } from '@/lib/feature-flags';
import { useLocale } from '@/lib/i18n/locale-provider';
import { AiBudgetFields, AiByoEngineFields } from './ai-settings-form-fields';
import { AiSettingsSkeleton } from './ai-settings-skeleton';
import { AiUsageCard } from './ai-usage-card';
import { ManagedProfileSelector } from './managed-profile-selector';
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
    return <AiSettingsSkeleton />;
  }

  if (state.loadError || !state.catalog || !state.savedConfig || !state.usage) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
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
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="primary" className="max-w-full">
            <CheckCircleIcon aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">
              {t('aiActiveEngineBadge').replace('{model}', savedConfig.model)}
            </span>
          </Badge>
          {!canEdit ? (
            <Badge variant="outline">
              <ShieldUserIcon aria-hidden="true" className="size-3.5" />
              <span>{t('aiReadOnlyBadge')}</span>
            </Badge>
          ) : null}
        </div>
      </header>

      {/* Primary Configuration Card (3 clear visual steps) */}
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
          <form onSubmit={state.handleSubmit} noValidate className="mt-5 space-y-6">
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

            {/* Step 1: Operating Mode */}
            <section className="space-y-2.5" aria-label={t('aiStep1Title')}>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('aiStep1Title')}
              </h2>
              <SegmentedTabs
                label={t('aiModeLabel')}
                value={state.mode}
                onChange={state.handleModeChange}
                options={[
                  { value: AiConfigMode.Managed, label: t('aiModeManaged') },
                  { value: AiConfigMode.ByoKey, label: t('aiModeByoKey') },
                ]}
              />
              <p className="text-xs text-muted-foreground">
                {state.mode === AiConfigMode.Managed
                  ? t('aiManagedReadyHint')
                  : t('aiByoKeyReadyHint')}
              </p>
            </section>

            {/* Step 2: Engine & Credentials */}
            <section
              className="space-y-3 border-t border-border/70 pt-5"
              aria-label={t('aiStep2Title')}
            >
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('aiStep2Title')}
              </h2>
              {state.mode === AiConfigMode.Managed && state.catalog.managedProfiles.length > 0 ? (
                <ManagedProfileSelector
                  profiles={state.catalog.managedProfiles}
                  selectedProvider={state.provider}
                  selectedModel={state.model}
                  onSelect={state.applyManagedProfile}
                />
              ) : (
                <AiByoEngineFields
                  providerId={providerId}
                  modelId={modelId}
                  baseUrlId={baseUrlId}
                  apiKeyId={apiKeyId}
                  mode={state.mode}
                  provider={state.provider}
                  model={state.model}
                  baseUrl={state.baseUrl}
                  apiKeyInput={state.apiKeyInput}
                  savedConfig={savedConfig}
                  modelsForProvider={state.modelsForProvider}
                  fieldErrors={state.fieldErrors}
                  onProviderChange={state.handleProviderChange}
                  onModelChange={(next) => {
                    state.setModel(next);
                    state.setSaveSuccess(false);
                    state.setTestResult(null);
                    state.clearFieldError('model');
                  }}
                  onBaseUrlChange={(next) => {
                    state.setBaseUrl(next);
                    state.setSaveSuccess(false);
                    state.setTestResult(null);
                    state.clearFieldError('baseUrl');
                  }}
                  onApiKeyChange={(next) => {
                    state.setApiKeyInput(next);
                    state.setSaveSuccess(false);
                    state.clearFieldError('apiKey');
                  }}
                  onApplyPreset={state.applyOpenSourcePreset}
                />
              )}
            </section>

            {/* Step 3: Monthly Budget & Controls */}
            <section
              className="space-y-3 border-t border-border/70 pt-5"
              aria-label={t('aiStep3Title')}
            >
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('aiStep3Title')}
              </h2>
              <AiBudgetFields
                limitId={limitId}
                autoReplyId={autoReplyId}
                monthlyLimitInput={state.monthlyLimitInput}
                maxLimit={state.maxLimit}
                autoReplyEnabled={state.autoReplyEnabled}
                fieldErrors={state.fieldErrors}
                onMonthlyLimitChange={(next) => {
                  state.setMonthlyLimitInput(next);
                  state.setSaveSuccess(false);
                }}
                onAutoReplyChange={(next) => {
                  state.setAutoReplyEnabled(next);
                  state.setSaveSuccess(false);
                }}
                onClearError={state.clearFieldError}
              />
            </section>

            {/* Sticky-feeling Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
              <div className="flex items-center gap-2 text-xs">
                {state.hasUnsavedChanges ? (
                  <>
                    <Badge variant="warning">{t('aiUnsavedChangesLabel')}</Badge>
                    <button
                      type="button"
                      onClick={state.resetChanges}
                      disabled={state.saving || state.testing}
                      className="cursor-pointer font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline disabled:opacity-50"
                    >
                      {t('aiResetChangesButton')}
                    </button>
                  </>
                ) : (
                  <span className="text-muted-foreground">{t('aiAllSavedLabel')}</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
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
            </div>
          </form>
        )}
      </Card>

      {/* Secondary Section: Monthly Usage & Built-in Zero-Cost Solver */}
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
