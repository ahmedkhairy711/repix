import { ApprovalRequestStatus } from '@repix/contracts';
import type { ApprovalRequestDto } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CheckCircleIcon } from '@/components/ui/icons';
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

export function ApprovalsTab({
  workspaceId,
  canEdit,
  approvals,
  onReloadApprovals,
  onError,
  onSuccess,
}: ApprovalsTabProps): ReactElement {
  const { t, locale } = useLocale();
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
    return <Card className="p-6 text-sm text-muted-foreground">{t('copilotApprovalsEmpty')}</Card>;
  }

  return (
    <div className="space-y-4">
      {approvals.map((req) => (
        <Card key={req.id} className="space-y-3 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {locale === 'ar' ? req.actionDisplayNameAr : req.actionDisplayNameEn}
              </h3>
              <p className="text-xs text-muted-foreground">
                {req.requestedByName ?? req.requestedByExternalUserId} · {req.summaryText}
              </p>
            </div>
            <Badge variant={req.status === ApprovalRequestStatus.Approved ? 'success' : 'outline'}>
              {req.status === ApprovalRequestStatus.Approved ? (
                <CheckCircleIcon aria-hidden="true" className="size-3.5" />
              ) : null}
              <span>{req.status}</span>
            </Badge>
          </div>

          <pre
            dir="ltr"
            className="overflow-x-auto rounded-sm bg-muted p-3 text-xs text-muted-foreground"
          >
            {JSON.stringify(req.redactedPayloadJson, null, 2)}
          </pre>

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
      ))}
    </div>
  );
}
