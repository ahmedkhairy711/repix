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
import { AuditCharts } from './audit-charts';

interface AuditTabProps {
  workspaceId: string;
  selectedSystem: ExternalSystemDto | null;
  onError: (msg: string | null) => void;
}

function getExecutionStatusMeta(
  status: string,
  isAr: boolean,
): { label: string; variant: 'success' | 'error' | 'warning' | 'outline' } {
  if (status === 'completed') {
    return { label: isAr ? 'ناجحة' : 'Completed', variant: 'success' };
  }
  if (status === 'denied' || status === 'blocked') {
    return { label: isAr ? 'مرفوضة بقواعد الأمان' : 'Blocked by Policy', variant: 'error' };
  }
  if (status === 'failed') {
    return { label: isAr ? 'فشل التنفيذ' : 'Failed', variant: 'error' };
  }
  if (status === 'pending_approval') {
    return { label: isAr ? 'بانتظار موافقة مدير' : 'Pending Approval', variant: 'warning' };
  }
  return { label: status, variant: 'outline' };
}

export function AuditTab({ workspaceId, selectedSystem, onError }: AuditTabProps): ReactElement {
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';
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
        <div>
          <h2 className="text-base font-semibold text-foreground">
            {isAr
              ? `سجل النشاط والتدقيق — ${selectedSystem.name}`
              : `Activity & Audit — ${selectedSystem.name}`}
          </h2>
          <p className="text-xs text-muted-foreground">
            {isAr
              ? 'متابعة فورية لكل عملية نفّذها المساعد أو أوقفتها قواعد الأمان مع الرسوم البيانية.'
              : 'Live overview of every action executed or blocked by your safety rules.'}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading}
          onClick={() => void handleRefresh()}
        >
          {loading ? <Spinner /> : <RestartIcon aria-hidden="true" className="size-4" />}
          <span>{isAr ? 'تحديث' : 'Refresh'}</span>
        </Button>
      </div>

      {auditSummary ? (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">
                {isAr ? 'إجمالي التنفيذات' : 'Total Executions'}
              </p>
              <p className="mt-1 text-2xl font-semibold text-foreground">
                {auditSummary.totalExecutions}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">{isAr ? 'عمليات ناجحة' : 'Completed'}</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-600">
                {auditSummary.completedCount}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">
                {isAr ? 'فشل / مرفوض' : 'Failed / Denied'}
              </p>
              <p className="mt-1 text-2xl font-semibold text-destructive">
                {auditSummary.failedCount}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">{isAr ? 'متوسط السرعة' : 'Avg Speed'}</p>
              <p className="mt-1 text-2xl font-semibold text-foreground">
                {auditSummary.avgDurationMs !== null
                  ? `${String(auditSummary.avgDurationMs)}ms`
                  : '—'}
              </p>
            </Card>
          </div>

          <AuditCharts summary={auditSummary} />

          <Card className="space-y-3 p-5">
            <h3 className="text-sm font-semibold text-foreground">
              {isAr ? 'أحدث عمليات التنفيذ' : 'Recent Executions'}
            </h3>
            {auditSummary.recentExecutions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {isAr
                  ? 'لا توجد عمليات منفّذة لهذا النظام حتى الآن.'
                  : 'No executions recorded for this system yet.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="px-2 py-2 text-start">{isAr ? 'الأداة' : 'Action'}</th>
                      <th className="px-2 py-2 text-start">{isAr ? 'الموظف' : 'Employee'}</th>
                      <th className="px-2 py-2 text-start">{isAr ? 'النتيجة' : 'Outcome'}</th>
                      <th className="px-2 py-2 text-start">HTTP</th>
                      <th className="px-2 py-2 text-start">{isAr ? 'السرعة' : 'Duration'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditSummary.recentExecutions.map((row) => {
                      const statusMeta = getExecutionStatusMeta(row.status, isAr);
                      return (
                        <tr key={row.id} className="border-b border-border/60">
                          <td className="px-2 py-2 font-medium text-foreground">
                            {isAr ? row.actionDisplayNameAr : row.actionDisplayNameEn}
                          </td>
                          <td dir="ltr" className="px-2 py-2 font-mono text-muted-foreground">
                            {row.requestedByExternalUserId}
                          </td>
                          <td className="px-2 py-2">
                            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                          </td>
                          <td dir="ltr" className="px-2 py-2 font-mono">
                            {row.httpStatus ?? '—'}
                          </td>
                          <td dir="ltr" className="px-2 py-2 font-mono text-muted-foreground">
                            {row.durationMs !== null ? `${String(row.durationMs)}ms` : '—'}
                          </td>
                        </tr>
                      );
                    })}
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
