import type { ExternalSystemDto, SystemAuditSummaryDto } from '@repix/contracts';
import { useEffect, useState, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RestartIcon } from '@/components/ui/icons';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { actionStudioApi } from './action-studio-api';

interface AuditTabProps {
  workspaceId: string;
  selectedSystem: ExternalSystemDto | null;
  onError: (msg: string | null) => void;
}

export function AuditTab({ workspaceId, selectedSystem, onError }: AuditTabProps): ReactElement {
  const { t, locale } = useLocale();
  const [auditSummary, setAuditSummary] = useState<SystemAuditSummaryDto | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedSystem) {
      return undefined;
    }
    const systemId = selectedSystem.id;
    const controller = new AbortController();
    async function run(): Promise<void> {
      try {
        const summary = await actionStudioApi.getSystemAudit(
          workspaceId,
          systemId,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setAuditSummary(summary);
        }
      } catch {
        // Keep previous snapshot on abort/error
      }
    }
    void run();
    return () => controller.abort();
  }, [workspaceId, selectedSystem]);

  if (!selectedSystem) {
    return <Alert variant="info">{t('copilotSelectSystemFirst')}</Alert>;
  }

  const handleRefresh = async (): Promise<void> => {
    setLoading(true);
    try {
      setAuditSummary(await actionStudioApi.getSystemAudit(workspaceId, selectedSystem.id));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioLoadError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-foreground">
          {locale === 'ar'
            ? `سجل النشاط والتدقيق — ${selectedSystem.name}`
            : `Activity & Audit — ${selectedSystem.name}`}
        </h2>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading}
          onClick={() => void handleRefresh()}
        >
          {loading ? <Spinner /> : <RestartIcon aria-hidden="true" className="size-4" />}
          <span>{locale === 'ar' ? 'تحديث' : 'Refresh'}</span>
        </Button>
      </div>

      {auditSummary ? (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">
                {locale === 'ar' ? 'إجمالي التنفيذات' : 'Total Executions'}
              </p>
              <p className="mt-1 text-2xl font-semibold text-foreground">
                {auditSummary.totalExecutions}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">
                {locale === 'ar' ? 'عمليات ناجحة' : 'Completed'}
              </p>
              <p className="mt-1 text-2xl font-semibold text-emerald-600">
                {auditSummary.completedCount}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">
                {locale === 'ar' ? 'فشل / مرفوض' : 'Failed / Denied'}
              </p>
              <p className="mt-1 text-2xl font-semibold text-destructive">
                {auditSummary.failedCount}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">
                {locale === 'ar' ? 'متوسط الاستجابة' : 'Avg Latency'}
              </p>
              <p className="mt-1 text-2xl font-semibold text-foreground">
                {auditSummary.avgDurationMs !== null
                  ? `${String(auditSummary.avgDurationMs)}ms`
                  : '—'}
              </p>
            </Card>
          </div>

          {auditSummary.topActions.length > 0 ? (
            <Card className="space-y-3 p-5">
              <h3 className="text-sm font-semibold text-foreground">
                {locale === 'ar' ? 'أكثر الأدوات استخداماً' : 'Top Actions'}
              </h3>
              <div className="flex flex-wrap gap-2">
                {auditSummary.topActions.map((item) => (
                  <Badge key={item.actionSlug} variant="outline">
                    <span>{locale === 'ar' ? item.displayNameAr : item.displayNameEn}</span>
                    <span className="ms-1 font-semibold text-primary">({String(item.count)})</span>
                  </Badge>
                ))}
              </div>
            </Card>
          ) : null}

          <Card className="space-y-3 p-5">
            <h3 className="text-sm font-semibold text-foreground">
              {locale === 'ar' ? 'أحدث عمليات التنفيذ' : 'Recent Executions'}
            </h3>
            {auditSummary.recentExecutions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {locale === 'ar'
                  ? 'لا توجد عمليات منفّذة لهذا النظام حتى الآن.'
                  : 'No executions recorded for this system yet.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="px-2 py-2 text-start">
                        {locale === 'ar' ? 'الأداة' : 'Action'}
                      </th>
                      <th className="px-2 py-2 text-start">
                        {locale === 'ar' ? 'الموظف' : 'Actor'}
                      </th>
                      <th className="px-2 py-2 text-start">
                        {locale === 'ar' ? 'الحالة' : 'Status'}
                      </th>
                      <th className="px-2 py-2 text-start">HTTP</th>
                      <th className="px-2 py-2 text-start">
                        {locale === 'ar' ? 'الزمن' : 'Duration'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditSummary.recentExecutions.map((row) => (
                      <tr key={row.id} className="border-b border-border/60">
                        <td className="px-2 py-2 font-medium text-foreground">
                          {locale === 'ar' ? row.actionDisplayNameAr : row.actionDisplayNameEn}
                        </td>
                        <td dir="ltr" className="px-2 py-2 font-mono text-muted-foreground">
                          {row.requestedByExternalUserId}
                        </td>
                        <td className="px-2 py-2">
                          <Badge variant={row.status === 'completed' ? 'success' : 'outline'}>
                            {row.status}
                          </Badge>
                        </td>
                        <td dir="ltr" className="px-2 py-2 font-mono">
                          {row.httpStatus ?? '—'}
                        </td>
                        <td dir="ltr" className="px-2 py-2 font-mono text-muted-foreground">
                          {row.durationMs !== null ? `${String(row.durationMs)}ms` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : (
        <div className="flex items-center justify-center py-8">
          <Spinner />
        </div>
      )}
    </div>
  );
}
