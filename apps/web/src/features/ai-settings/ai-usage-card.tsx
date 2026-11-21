import type { AiFeatureSource, AiQuotaStatus, MonthlyAiUsageSummaryDto } from '@repix/contracts';
import type { ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/progress-bar';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';

const QUOTA_STATUS_LABEL: Record<AiQuotaStatus, MessageKey> = {
  ok: 'aiQuotaStatusOk',
  warning: 'aiQuotaStatusWarning',
  exceeded: 'aiQuotaStatusExceeded',
};

const QUOTA_STATUS_VARIANT: Record<AiQuotaStatus, 'success' | 'warning' | 'error'> = {
  ok: 'success',
  warning: 'warning',
  exceeded: 'error',
};

const FEATURE_SOURCE_LABEL: Record<AiFeatureSource, MessageKey> = {
  copilot: 'aiSourceCopilot',
  messaging: 'aiSourceMessaging',
  connection_test: 'aiSourceConnectionTest',
  eval: 'aiSourceEval',
};

export function AiUsageCard({ usage }: { usage: MonthlyAiUsageSummaryDto }): ReactElement {
  const { t, locale } = useLocale();
  const numberFmt = new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US');
  const usdFmt = new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  });

  return (
    <Card className="p-6 text-start">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 p-0">
        <div>
          <CardTitle className="text-base">{t('aiUsageTitle')}</CardTitle>
          <CardDescription className="mt-1">
            {t('aiUsageMonthSubtitle').replace('{month}', usage.month)}
          </CardDescription>
        </div>
        <Badge variant={QUOTA_STATUS_VARIANT[usage.quotaStatus]}>
          {t(QUOTA_STATUS_LABEL[usage.quotaStatus])}
        </Badge>
      </CardHeader>

      <div className="mt-5 space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <span className="font-medium tabular-nums text-foreground">
            {numberFmt.format(usage.totalTokens)} / {numberFmt.format(usage.monthlyTokenLimit)}{' '}
            {t('aiTokensUnit')}
          </span>
          <span className="text-xs tabular-nums text-muted-foreground">
            {usage.percentUsed.toFixed(1)}%
          </span>
        </div>
        <ProgressBar
          value={usage.totalTokens}
          max={usage.monthlyTokenLimit}
          label={t('aiUsageProgressLabel')}
        />
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-sm border border-border bg-muted/40 p-3">
          <dt className="text-xs text-muted-foreground">{t('aiEstimatedCostLabel')}</dt>
          <dd className="mt-1 text-base font-semibold tabular-nums text-foreground">
            {usdFmt.format(usage.estimatedCostUsd)}
          </dd>
        </div>
        <div className="rounded-sm border border-border bg-muted/40 p-3">
          <dt className="text-xs text-muted-foreground">{t('aiTotalRequestsLabel')}</dt>
          <dd className="mt-1 text-base font-semibold tabular-nums text-foreground">
            {numberFmt.format(usage.totalRequests)}
          </dd>
        </div>
        <div className="col-span-2 rounded-sm border border-border bg-muted/40 p-3 sm:col-span-1">
          <dt className="text-xs text-muted-foreground">{t('aiFailedRequestsLabel')}</dt>
          <dd className="mt-1 text-base font-semibold tabular-nums text-foreground">
            {numberFmt.format(usage.failedRequests)}
          </dd>
        </div>
      </dl>

      <div className="mt-5">
        <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t('aiUsageBreakdownTitle')}
        </h3>
        {usage.breakdown.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t('aiUsageEmpty')}</p>
        ) : (
          <ul className="mt-2 divide-y divide-border rounded-sm border border-border">
            {usage.breakdown.map((item) => (
              <li
                key={`${item.featureSource}-${item.mode}`}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
              >
                <span className="font-medium text-foreground">
                  {t(FEATURE_SOURCE_LABEL[item.featureSource])} ·{' '}
                  <span className="text-xs font-normal text-muted-foreground">
                    {item.mode === 'byo_key' ? t('aiModeByoKey') : t('aiModeManaged')}
                  </span>
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {numberFmt.format(item.requests)} {t('aiRequestsUnit')} ·{' '}
                  {numberFmt.format(item.totalTokens)} {t('aiTokensUnit')} ·{' '}
                  {usdFmt.format(item.estimatedCostUsd)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
