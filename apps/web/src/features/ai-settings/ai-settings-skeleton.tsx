import type { ReactElement } from 'react';
import { Card } from '@/components/ui/card';
import { useLocale } from '@/lib/i18n/locale-provider';

/**
 * Full-page shimmer skeleton matching the exact layout of `/app/settings/ai`
 * (Header -> Configuration 3-step Card -> Monthly Usage Card) for zero layout shift.
 */
export function AiSettingsSkeleton(): ReactElement {
  const { t } = useLocale();

  return (
    <output
      aria-busy="true"
      aria-label={t('aiLoading')}
      className="mx-auto block max-w-4xl space-y-6 p-4 text-start sm:p-6"
    >
      <span className="sr-only">{t('aiLoading')}</span>

      {/* Header skeleton */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="repix-skeleton size-7 rounded-md" />
            <div className="repix-skeleton h-7 w-52 rounded-md" />
          </div>
          <div className="repix-skeleton h-4 w-80 max-w-full rounded-sm" />
        </div>
        <div className="repix-skeleton h-7 w-40 rounded-full" />
      </div>

      {/* Main Configuration Card skeleton */}
      <Card className="space-y-6 p-6">
        <div className="space-y-2">
          <div className="repix-skeleton h-5 w-40 rounded-sm" />
          <div className="repix-skeleton h-4 w-72 max-w-full rounded-sm" />
        </div>

        {/* Step 1: Mode segmented control */}
        <div className="space-y-2.5">
          <div className="repix-skeleton h-4 w-28 rounded-sm" />
          <div className="repix-skeleton h-11 w-full max-w-md rounded-md" />
          <div className="repix-skeleton h-3.5 w-80 max-w-full rounded-sm" />
        </div>

        {/* Step 2: 2x2 Managed profile cards */}
        <div className="space-y-3 border-t border-border/60 pt-5">
          <div className="flex items-center justify-between gap-2">
            <div className="repix-skeleton h-4 w-36 rounded-sm" />
            <div className="repix-skeleton h-4 w-32 rounded-sm" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="space-y-3 rounded-lg border border-border/70 bg-card p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="repix-skeleton h-4 w-36 rounded-sm" />
                  <div className="repix-skeleton h-5 w-16 rounded-full" />
                </div>
                <div className="space-y-1.5">
                  <div className="repix-skeleton h-3 w-full rounded-sm" />
                  <div className="repix-skeleton h-3 w-4/5 rounded-sm" />
                </div>
                <div className="repix-skeleton h-3 w-32 rounded-sm" />
              </div>
            ))}
          </div>
        </div>

        {/* Step 3: Monthly limit + presets */}
        <div className="space-y-2.5 border-t border-border/60 pt-5">
          <div className="repix-skeleton h-4 w-36 rounded-sm" />
          <div className="repix-skeleton h-11 w-full rounded-sm" />
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="repix-skeleton h-7 w-16 rounded-full" />
            ))}
          </div>
        </div>

        {/* Action footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
          <div className="repix-skeleton h-4 w-36 rounded-sm" />
          <div className="flex items-center gap-3">
            <div className="repix-skeleton h-10 w-32 rounded-sm" />
            <div className="repix-skeleton h-10 w-32 rounded-sm" />
          </div>
        </div>
      </Card>

      {/* Usage Card skeleton */}
      <Card className="space-y-5 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <div className="repix-skeleton h-5 w-48 rounded-sm" />
            <div className="repix-skeleton h-3.5 w-32 rounded-sm" />
          </div>
          <div className="repix-skeleton h-6 w-24 rounded-full" />
        </div>
        <div className="space-y-2">
          <div className="flex justify-between">
            <div className="repix-skeleton h-4 w-44 rounded-sm" />
            <div className="repix-skeleton h-3.5 w-10 rounded-sm" />
          </div>
          <div className="repix-skeleton h-2.5 w-full rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="space-y-2 rounded-sm border border-border/60 bg-muted/30 p-3">
              <div className="repix-skeleton h-3 w-20 rounded-sm" />
              <div className="repix-skeleton h-5 w-16 rounded-sm" />
            </div>
          ))}
        </div>
      </Card>
    </output>
  );
}
