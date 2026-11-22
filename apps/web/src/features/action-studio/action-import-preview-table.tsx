import {
  ActionDiscoveryOperation,
  ActionRiskTier,
  type DiscoveredActionDraftDto,
  type PreviewActionDiscoveryResultDto,
} from '@repix/contracts';
import type { ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckCircleIcon, StarsMinimalisticIcon } from '@/components/ui/icons';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { RISK_LABELS } from './action-studio-constants';

interface ActionImportPreviewTableProps {
  preview: PreviewActionDiscoveryResultDto;
  drafts: readonly DiscoveredActionDraftDto[];
  selectedSlugs: ReadonlySet<string>;
  showNoisy: boolean;
  enriching: boolean;
  committing: boolean;
  onToggleShowNoisy: () => void;
  onToggleSlug: (slug: string) => void;
  onChangeRiskTier: (slug: string, tier: ActionRiskTier) => void;
  onEnrichSelected: () => Promise<void>;
  onCommitSelected: () => Promise<void>;
  onDiscard: () => void;
}

export function ActionImportPreviewTable({
  preview,
  drafts,
  selectedSlugs,
  showNoisy,
  enriching,
  committing,
  onToggleShowNoisy,
  onToggleSlug,
  onChangeRiskTier,
  onEnrichSelected,
  onCommitSelected,
  onDiscard,
}: ActionImportPreviewTableProps): ReactElement {
  const { locale } = useLocale();
  const isAr = locale === 'ar';

  const visibleDrafts = showNoisy ? drafts : drafts.filter((d) => !d.isNoisy);
  const selectedCount = drafts.filter((d) => selectedSlugs.has(d.slug)).length;

  return (
    <div className="space-y-3 rounded-xl border border-primary/25 bg-primary/[0.02] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="primary">{preview.detectedFormat.toUpperCase()}</Badge>
          <span className="text-sm font-semibold text-foreground">
            {isAr
              ? `تم اكتشاف ${String(preview.totalParsed)} أداة (${String(selectedCount)} محددة للاستيراد)`
              : `Discovered ${String(preview.totalParsed)} actions (${String(selectedCount)} selected)`}
          </span>
          {preview.sanitizedHeadersCount > 0 ? (
            <Badge variant="success">
              {isAr
                ? `تم حجب ${String(preview.sanitizedHeadersCount)} ترويسة مصادقة تلقائياً`
                : `${String(preview.sanitizedHeadersCount)} auth header(s) stripped`}
            </Badge>
          ) : null}
        </div>

        {preview.noisyCount > 0 ? (
          <Button type="button" size="sm" variant="ghost" onClick={onToggleShowNoisy}>
            {showNoisy
              ? isAr
                ? `إخفاء المسارات غير المطلوبة (${String(preview.noisyCount)})`
                : `Hide noisy endpoints (${String(preview.noisyCount)})`
              : isAr
                ? `إظهار مسارات الدخول/الصحة المخفية (${String(preview.noisyCount)})`
                : `Show hidden auth/health (${String(preview.noisyCount)})`}
          </Button>
        ) : null}
      </div>

      {preview.resolvedSpecUrl ? (
        <p dir="ltr" className="truncate font-mono text-[11px] text-muted-foreground">
          {preview.resolvedSpecUrl}
        </p>
      ) : null}

      <div className="max-h-80 space-y-2 overflow-y-auto pe-1">
        {visibleDrafts.map((draft) => {
          const checked = selectedSlugs.has(draft.slug);
          return (
            <div
              key={draft.slug}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${
                checked ? 'border-primary/40 bg-card' : 'border-border/60 bg-muted/20 opacity-75'
              }`}
            >
              <label
                aria-label={isAr ? draft.displayNameAr : draft.displayNameEn}
                className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleSlug(draft.slug)}
                  className="mt-1 size-4 shrink-0 accent-primary"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline">{draft.httpMethod}</Badge>
                    <span className="truncate text-xs font-semibold text-foreground">
                      {isAr ? draft.displayNameAr : draft.displayNameEn}
                    </span>
                    <Badge
                      variant={
                        draft.operation === ActionDiscoveryOperation.Update ? 'warning' : 'success'
                      }
                    >
                      {draft.operation === ActionDiscoveryOperation.Update
                        ? isAr
                          ? 'تحديث آمن للـ Schema'
                          : 'Safe Schema Update'
                        : isAr
                          ? 'جديد'
                          : 'New'}
                    </Badge>
                    {draft.isNoisy ? (
                      <Badge variant="outline">{isAr ? 'مُصفّى' : 'Noisy'}</Badge>
                    ) : null}
                  </div>
                  <p dir="ltr" className="truncate font-mono text-[11px] text-muted-foreground">
                    {draft.pathTemplate}
                  </p>
                  <p className="line-clamp-1 text-[11px] text-muted-foreground">
                    {draft.description}
                  </p>
                </div>
              </label>

              <div className="w-44 shrink-0">
                <Listbox<ActionRiskTier>
                  aria-label={`${draft.slug} risk tier`}
                  value={draft.riskTier}
                  onChange={(nextTier) => onChangeRiskTier(draft.slug, nextTier)}
                  options={[
                    { value: ActionRiskTier.Tier0Read, label: RISK_LABELS.tier_0_read[locale] },
                    {
                      value: ActionRiskTier.Tier1WriteLow,
                      label: RISK_LABELS.tier_1_write_low[locale],
                    },
                    {
                      value: ActionRiskTier.Tier2WriteHigh,
                      label: RISK_LABELS.tier_2_write_high[locale],
                    },
                    {
                      value: ActionRiskTier.Tier3Blocked,
                      label: RISK_LABELS.tier_3_blocked[locale],
                    },
                  ]}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button type="button" size="sm" variant="ghost" onClick={onDiscard}>
          {isAr ? 'إلغاء المعاينة' : 'Cancel Preview'}
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={enriching || committing || selectedCount === 0}
            onClick={() => void onEnrichSelected()}
          >
            {enriching ? (
              <Spinner />
            ) : (
              <StarsMinimalisticIcon aria-hidden="true" className="size-4 text-primary" />
            )}
            <span>{isAr ? 'تسمية ووصف ذكي بالعربي (AI)' : 'AI Auto-Enrich Names (AR/EN)'}</span>
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={committing || enriching || selectedCount === 0}
            onClick={() => void onCommitSelected()}
          >
            {committing ? <Spinner /> : <CheckCircleIcon aria-hidden="true" className="size-4" />}
            <span>
              {isAr
                ? `استيراد المحدد (${String(selectedCount)})`
                : `Import Selected (${String(selectedCount)})`}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
