import type { ReactElement } from 'react';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import { OPEN_SOURCE_AI_PRESETS, type OpenSourceAiPreset } from './use-ai-settings';

export interface OpenSourcePresetPanelProps {
  baseUrlId: string;
  baseUrl: string;
  model: string;
  baseUrlError: string | null;
  onBaseUrlChange: (nextValue: string) => void;
  onApplyPreset: (preset: OpenSourceAiPreset) => void;
}

export function OpenSourcePresetPanel({
  baseUrlId,
  baseUrl,
  model,
  baseUrlError,
  onBaseUrlChange,
  onApplyPreset,
}: OpenSourcePresetPanelProps): ReactElement {
  const { t } = useLocale();
  const normalizedUrl = baseUrl.trim().replace(/\/+$/, '');
  const normalizedModel = model.trim();

  return (
    <div className="space-y-3.5 rounded-md border border-border/80 bg-muted/25 p-4">
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-muted-foreground">
          {t('aiPresetsLabel')}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {OPEN_SOURCE_AI_PRESETS.map((preset) => {
            const isActive = normalizedUrl === preset.baseUrl && normalizedModel === preset.model;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onApplyPreset(preset)}
                className={cn(
                  'inline-flex cursor-pointer items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  isActive
                    ? 'border-primary bg-primary/12 text-primary'
                    : 'border-border bg-card text-foreground hover:border-primary/60 hover:bg-accent',
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <FormField
        id={baseUrlId}
        label={t('aiBaseUrlLabel')}
        errorKey={null}
        hint={t('aiBaseUrlHint')}
        required
      >
        <Input
          id={baseUrlId}
          dir="ltr"
          value={baseUrl}
          aria-invalid={baseUrlError !== null}
          onChange={(event) => onBaseUrlChange(event.target.value)}
          placeholder={t('aiBaseUrlPlaceholder')}
        />
        {baseUrlError ? (
          <p role="alert" className="mt-1 text-xs font-medium text-error">
            {baseUrlError}
          </p>
        ) : null}
      </FormField>

      <details className="rounded-sm border border-border/70 bg-card/80 px-3 py-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground select-none">
          {t('aiOpenSourceGuideSummary')}
        </summary>
        <ol className="mt-2 list-decimal space-y-1 ps-5 leading-relaxed">
          <li>{t('aiOpenSourceGuideStep1')}</li>
          <li>{t('aiOpenSourceGuideStep2')}</li>
          <li>{t('aiOpenSourceGuideStep3')}</li>
        </ol>
      </details>
    </div>
  );
}
