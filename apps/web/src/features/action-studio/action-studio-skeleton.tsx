import type { ReactElement } from 'react';
import { Card } from '@/components/ui/card';
import { useLocale } from '@/lib/i18n/locale-provider';

/**
 * Full-page shimmer skeleton matching `/app/copilot` (`ActionStudioPage`)
 * (Header -> 3-Step Journey -> Segmented Tabs -> Systems + Guide cards) for zero CLS.
 */
export function ActionStudioSkeleton(): ReactElement {
  const { t } = useLocale();

  return (
    <output
      aria-busy="true"
      aria-label={t('copilotStudioLoading')}
      className="mx-auto block max-w-5xl space-y-6 p-4 text-start sm:p-6"
    >
      <span className="sr-only">{t('copilotStudioLoading')}</span>

      {/* Header skeleton */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="repix-skeleton size-7 rounded-md" />
            <div className="repix-skeleton h-7 w-56 rounded-md" />
          </div>
          <div className="repix-skeleton h-4 w-96 max-w-full rounded-sm" />
        </div>
        <div className="repix-skeleton h-7 w-36 rounded-full" />
      </div>

      {/* 3-Step progress cards skeleton */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((idx) => (
          <Card key={idx} className="flex items-center gap-3 p-4">
            <div className="repix-skeleton size-7 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="repix-skeleton h-3.5 w-32 rounded-sm" />
              <div className="repix-skeleton h-3 w-24 rounded-sm" />
            </div>
          </Card>
        ))}
      </div>

      {/* Segmented tabs bar skeleton */}
      <div className="repix-skeleton h-11 w-full max-w-2xl rounded-md" />

      {/* 2-Column Connected Systems skeleton */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[0, 1].map((idx) => (
          <Card key={idx} className="space-y-3.5 p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-2">
                <div className="repix-skeleton h-5 w-40 rounded-sm" />
                <div className="repix-skeleton h-3.5 w-52 rounded-sm" />
              </div>
              <div className="repix-skeleton h-6 w-20 rounded-full" />
            </div>
            <div className="repix-skeleton h-6 w-36 rounded-full" />
            <div className="repix-skeleton h-10 w-full rounded-sm" />
            <div className="flex flex-wrap gap-2 pt-1">
              <div className="repix-skeleton h-8 w-24 rounded-sm" />
              <div className="repix-skeleton h-8 w-28 rounded-sm" />
              <div className="repix-skeleton h-8 w-24 rounded-sm" />
            </div>
          </Card>
        ))}
      </div>

      {/* Setup guide card skeleton */}
      <Card className="space-y-4 p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="repix-skeleton h-5 w-56 rounded-sm" />
            <div className="repix-skeleton h-3.5 w-80 max-w-full rounded-sm" />
          </div>
          <div className="repix-skeleton h-9 w-44 rounded-full" />
        </div>
        <div className="space-y-2.5">
          {[0, 1, 2].map((row) => (
            <div key={row} className="repix-skeleton h-12 w-full rounded-md" />
          ))}
        </div>
      </Card>
    </output>
  );
}

/** Compact shimmer skeleton shown inside the Actions list while switching systems. */
export function ActionsListSkeleton(): ReactElement {
  return (
    <output aria-busy="true" className="block space-y-3">
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/70 p-3.5"
        >
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="repix-skeleton h-5 w-12 rounded-sm" />
              <div className="repix-skeleton h-4 w-36 rounded-sm" />
              <div className="repix-skeleton h-3.5 w-40 rounded-sm" />
            </div>
            <div className="flex items-center gap-2">
              <div className="repix-skeleton h-5 w-16 rounded-full" />
              <div className="repix-skeleton h-5 w-24 rounded-full" />
            </div>
          </div>
          <div className="flex gap-2">
            <div className="repix-skeleton h-8 w-28 rounded-sm" />
            <div className="repix-skeleton h-8 w-20 rounded-sm" />
          </div>
        </div>
      ))}
    </output>
  );
}
