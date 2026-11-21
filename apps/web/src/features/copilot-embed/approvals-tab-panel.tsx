import type { ApprovalRequestDto } from '@repix/contracts';
import type { ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RestartIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import type { CopilotEmbedCopy } from './copilot-embed-types';
import { formatHumanDisplayValue, localizeFieldLabel } from './copilot-field-format';

interface ApprovalsTabPanelProps {
  approvals: ApprovalRequestDto[];
  loading: boolean;
  decidingApprovalId: string | null;
  reasonByApprovalId: Record<string, string>;
  errorBanner: string | null;
  locale: 'ar' | 'en';
  copy: CopilotEmbedCopy;
  onRefresh: () => void;
  onReasonChange: (approvalId: string, reason: string) => void;
  onDecide: (approvalId: string, decision: 'approve' | 'reject') => void;
}

export function ApprovalsTabPanel({
  approvals,
  loading,
  decidingApprovalId,
  reasonByApprovalId,
  errorBanner,
  locale,
  copy,
  onRefresh,
  onReasonChange,
  onDecide,
}: ApprovalsTabPanelProps): ReactElement {
  return (
    <div className="flex-1 space-y-3 overflow-y-auto p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">{copy.tabApprovals}</h2>
        <Button type="button" size="sm" variant="outline" disabled={loading} onClick={onRefresh}>
          <RestartIcon aria-hidden="true" className="size-4" />
          <span>{copy.refresh}</span>
        </Button>
      </div>

      {errorBanner ? <Alert variant="error">{errorBanner}</Alert> : null}

      {approvals.length === 0 ? (
        <Card className="p-4 text-sm text-muted-foreground">{copy.approvalEmpty}</Card>
      ) : (
        approvals.map((req) => (
          <Card key={req.id} className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {locale === 'ar' ? req.actionDisplayNameAr : req.actionDisplayNameEn}
                </p>
                <p className="text-xs text-muted-foreground">
                  {copy.requesterLabel}: {req.requestedByName ?? req.requestedByExternalUserId}
                </p>
              </div>
              <Badge variant="outline">{copy.approvalBadge}</Badge>
            </div>

            <p className="text-xs text-foreground">{req.summaryText}</p>

            {req.redactedPayloadJson &&
            typeof req.redactedPayloadJson === 'object' &&
            !Array.isArray(req.redactedPayloadJson) ? (
              <dl className="grid grid-cols-2 gap-2 rounded-sm bg-muted p-2.5 text-xs">
                {Object.entries(req.redactedPayloadJson).map(([key, val]) => (
                  <div key={key} className="min-w-0">
                    <dt className="truncate text-[11px] text-muted-foreground">
                      {localizeFieldLabel(key, null, locale)}
                    </dt>
                    <dd className="truncate font-medium text-foreground">
                      {formatHumanDisplayValue(val, locale)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            <Input
              placeholder={copy.reasonPlaceholder}
              value={reasonByApprovalId[req.id] ?? ''}
              onChange={(e) => onReasonChange(req.id, e.target.value)}
            />

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={decidingApprovalId === req.id}
                onClick={() => onDecide(req.id, 'reject')}
              >
                {copy.reject}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={decidingApprovalId === req.id}
                onClick={() => onDecide(req.id, 'approve')}
              >
                {decidingApprovalId === req.id ? <Spinner /> : null}
                <span>{copy.approve}</span>
              </Button>
            </div>
          </Card>
        ))
      )}
    </div>
  );
}
