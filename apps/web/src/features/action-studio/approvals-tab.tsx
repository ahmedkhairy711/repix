import { ApprovalRequestStatus } from '@repix/contracts';
import type { ApprovalRequestDto } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CheckCircleIcon, ShieldUserIcon } from '@/components/ui/icons';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { actionStudioApi } from './action-studio-api';

interface ApprovalsTabProps {
  workspaceId: string;
  canEdit: boolean;
  approvals: ApprovalRequestDto[];
  onReloadApprovals: () => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}

function getApprovalBadge(
  status: ApprovalRequestStatus,
  isAr: boolean,
): { label: string; variant: 'success' | 'warning' | 'error' | 'outline' } {
  const map: Record<
    ApprovalRequestStatus,
    { labelAr: string; labelEn: string; variant: 'success' | 'warning' | 'error' | 'outline' }
  > = {
    [ApprovalRequestStatus.Approved]: {
      labelAr: 'تمت الموافقة',
      labelEn: 'Approved',
      variant: 'success',
    },
    [ApprovalRequestStatus.Pending]: {
      labelAr: 'بانتظار قرارك',
      labelEn: 'Waiting for Decision',
      variant: 'warning',
    },
    [ApprovalRequestStatus.Rejected]: {
      labelAr: 'مرفوض',
      labelEn: 'Rejected',
      variant: 'error',
    },
    [ApprovalRequestStatus.Expired]: {
      labelAr: 'منتهي الصلاحية',
      labelEn: 'Expired',
      variant: 'outline',
    },
  };
  const entry = map[status];
  return { label: isAr ? entry.labelAr : entry.labelEn, variant: entry.variant };
}

export function ApprovalsTab({
  workspaceId,
  canEdit,
  approvals,
  onReloadApprovals,
  onError,
  onSuccess,
}: ApprovalsTabProps): ReactElement {
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const handleDecide = async (
    approvalId: string,
    decision: 'approve' | 'reject',
  ): Promise<void> => {
    if (!canEdit) {
      return;
    }
    setDecidingId(approvalId);
    onError(null);
    try {
      await actionStudioApi.decideApproval(workspaceId, approvalId, { decision });
      await onReloadApprovals();
      onSuccess(t('copilotApprovalDecided'));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setDecidingId(null);
    }
  };

  if (approvals.length === 0) {
    return (
      <Card className="space-y-3 p-6">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ShieldUserIcon aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {isAr ? 'لا توجد طلبات موافقة معلّقة حالياً' : t('copilotApprovalsEmpty')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {isAr
                ? 'عندما يطلب موظف عملية حساسة (المستوى 2) أو تخالف إحدى قواعد الموافقة التي وضعتها، ستظهر هنا فوراً لتوافق عليها أو ترفضها بضغطة زر.'
                : 'Whenever an employee requests a Level 2 sensitive action or triggers a Manager Approval rule, it appears right here for 1-click approve or reject.'}
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {approvals.map((req) => {
        const badge = getApprovalBadge(req.status, isAr);
        const payloadEntries = Object.entries(req.redactedPayloadJson);
        return (
          <Card key={req.id} className="space-y-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  {isAr ? req.actionDisplayNameAr : req.actionDisplayNameEn}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {req.requestedByName ?? req.requestedByExternalUserId} · {req.summaryText}
                </p>
              </div>
              <Badge variant={badge.variant}>
                {req.status === ApprovalRequestStatus.Approved ? (
                  <CheckCircleIcon aria-hidden="true" className="size-3.5" />
                ) : null}
                <span>{badge.label}</span>
              </Badge>
            </div>

            {payloadEntries.length > 0 ? (
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs sm:grid-cols-2">
                {payloadEntries.map(([key, val]) => (
                  <div key={key} className="flex items-center justify-between gap-2">
                    <span className="font-medium text-muted-foreground">{key}</span>
                    <span dir="ltr" className="truncate font-mono text-foreground">
                      {typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val)}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            {canEdit && req.status === ApprovalRequestStatus.Pending ? (
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={decidingId === req.id}
                  onClick={() => void handleDecide(req.id, 'reject')}
                >
                  {t('copilotRejectButton')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={decidingId === req.id}
                  onClick={() => void handleDecide(req.id, 'approve')}
                >
                  {decidingId === req.id ? <Spinner /> : null}
                  <span>{t('copilotApproveButton')}</span>
                </Button>
              </div>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}
