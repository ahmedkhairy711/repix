import type { SystemAuditSummaryDto } from '@repix/contracts';
import type { ReactElement } from 'react';
import { Card } from '@/components/ui/card';
import { useLocale } from '@/lib/i18n/locale-provider';

interface AuditChartsProps {
  summary: SystemAuditSummaryDto;
}

export function AuditCharts({ summary }: AuditChartsProps): ReactElement {
  const { locale } = useLocale();
  const isAr = locale === 'ar';

  const total = summary.totalExecutions;
  const completed = summary.completedCount;
  const failed = summary.failedCount;
  const awaiting = summary.awaitingApprovalCount;

  const successPct = total > 0 ? Math.round((completed / total) * 100) : 0;
  const failedPct = total > 0 ? Math.round((failed / total) * 100) : 0;
  const awaitingPct = total > 0 ? Math.round((awaiting / total) * 100) : 0;

  // SVG Donut ring geometry (radius 36, circumference ~226.2)
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const successStroke = total > 0 ? (completed / total) * circumference : 0;
  const failedStroke = total > 0 ? (failed / total) * circumference : 0;

  const maxActionCount = summary.topActions.reduce((max, item) => Math.max(max, item.count), 1);

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {/* Donut Chart: Execution Outcomes */}
      <Card className="space-y-4 p-5">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            {isAr ? 'مؤشر نجاح وأمان العمليات' : 'Execution Health & Safety Ratio'}
          </h3>
          <p className="text-xs text-muted-foreground">
            {isAr
              ? 'نسبة العمليات التي نُفذت بنجاح مقابل المرفوضة بقواعد الأمان أو الفاشلة.'
              : 'Share of completed actions vs blocked/failed attempts.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <div className="relative flex size-24 shrink-0 items-center justify-center">
            <svg viewBox="0 0 96 96" className="size-24 -rotate-90" aria-hidden="true">
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="10"
                className="text-muted"
              />
              {total > 0 ? (
                <>
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="10"
                    strokeDasharray={`${String(successStroke)} ${String(circumference)}`}
                    strokeLinecap="round"
                    className="text-emerald-500 transition-all"
                  />
                  {failed > 0 ? (
                    <circle
                      cx="48"
                      cy="48"
                      r={radius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="10"
                      strokeDasharray={`${String(failedStroke)} ${String(circumference)}`}
                      strokeDashoffset={String(-successStroke)}
                      className="text-destructive transition-all"
                    />
                  ) : null}
                </>
              ) : null}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-base font-bold text-foreground">
                {total > 0 ? `${String(successPct)}%` : '—'}
              </span>
              <span className="text-[10px] text-muted-foreground">{isAr ? 'نجاح' : 'Success'}</span>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-foreground">
                <span className="size-2.5 rounded-full bg-emerald-500" />
                {isAr ? 'عمليات ناجحة' : 'Completed'}
              </span>
              <span className="font-semibold text-foreground">
                {String(completed)} ({String(successPct)}%)
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-foreground">
                <span className="size-2.5 rounded-full bg-destructive" />
                {isAr ? 'مرفوضة / فاشلة' : 'Denied / Failed'}
              </span>
              <span className="font-semibold text-foreground">
                {String(failed)} ({String(failedPct)}%)
              </span>
            </div>
            {awaiting > 0 ? (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <span className="size-2.5 rounded-full bg-amber-500" />
                  {isAr ? 'بانتظار موافقة مدير' : 'Awaiting Approval'}
                </span>
                <span className="font-semibold text-foreground">
                  {String(awaiting)} ({String(awaitingPct)}%)
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </Card>

      {/* Horizontal Bar Chart: Most Used Actions */}
      <Card className="space-y-4 p-5">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            {isAr ? 'الأدوات الأكثر استخداماً من فريقك' : 'Most Used Actions by Your Team'}
          </h3>
          <p className="text-xs text-muted-foreground">
            {isAr
              ? 'توزيع مرات تشغيل كل أداة لمعرفة أكثر ما يوفّر وقت فريقك.'
              : 'Execution volume per action to see what saves your team the most time.'}
          </p>
        </div>

        {summary.topActions.length === 0 ? (
          <p className="py-4 text-xs text-muted-foreground">
            {isAr
              ? 'ستظهر الرسوم البيانية تلقائياً بمجرد بدء فريقك باستخدام المساعد.'
              : 'Charts will appear automatically once your team starts running actions.'}
          </p>
        ) : (
          <div className="space-y-3">
            {summary.topActions.slice(0, 5).map((item) => {
              const widthPct = Math.max(8, Math.round((item.count / maxActionCount) * 100));
              return (
                <div key={item.actionSlug} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-foreground">
                      {isAr ? item.displayNameAr : item.displayNameEn}
                    </span>
                    <span className="shrink-0 font-semibold text-primary">
                      {String(item.count)} {isAr ? 'مرة' : 'runs'}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${String(widthPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
