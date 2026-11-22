import {
  PlanTier,
  WorkspaceAccessState,
  WorkspaceStatus,
  type PlatformAdminWorkspaceDto,
  type UpdateTenantSubscriptionInput,
} from '@repix/contracts';
import type { ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Listbox } from '@/components/ui/listbox';
import { LtrLine } from '@/components/ui/ltr-line';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';

const PLAN_LABELS: Record<PlanTier, MessageKey> = {
  trial: 'planTierTrial',
  starter: 'planTierStarter',
  growth: 'planTierGrowth',
  enterprise: 'planTierEnterprise',
};

function accessBadgeProps(
  workspace: PlatformAdminWorkspaceDto,
  t: (key: MessageKey) => string,
): { variant: 'success' | 'warning' | 'error'; label: string } {
  switch (workspace.accessState) {
    case WorkspaceAccessState.Suspended:
      return { variant: 'error', label: t('platformAdminSuspendedBadge') };
    case WorkspaceAccessState.TrialExpired:
      return { variant: 'error', label: t('platformAdminExpiredBadge') };
    case WorkspaceAccessState.TrialExpiring:
      return {
        variant: 'warning',
        label: t('trialBadgeDaysLeft').replace('{days}', String(workspace.daysRemaining ?? 0)),
      };
    case WorkspaceAccessState.Active:
      return {
        variant: 'success',
        label:
          workspace.planTier === PlanTier.Trial && workspace.daysRemaining !== null
            ? t('trialBadgeDaysLeft').replace('{days}', String(workspace.daysRemaining))
            : t('platformAdminActiveBadge'),
      };
    default: {
      const exhaustive: never = workspace.accessState;
      throw new Error(`Unsupported access state: ${String(exhaustive)}`);
    }
  }
}

interface PlatformAdminWorkspaceCardProps {
  workspace: PlatformAdminWorkspaceDto;
  busy: boolean;
  onUpdate: (workspaceId: string, input: UpdateTenantSubscriptionInput) => void;
  onRequestToggleStatus: (workspace: PlatformAdminWorkspaceDto) => void;
}

export function PlatformAdminWorkspaceCard({
  workspace,
  busy,
  onUpdate,
  onRequestToggleStatus,
}: PlatformAdminWorkspaceCardProps): ReactElement {
  const { t, locale } = useLocale();
  const statusBadge = accessBadgeProps(workspace, t);
  const isSuspended = workspace.status === WorkspaceStatus.Suspended;
  const expiryText = workspace.trialEndsAt
    ? new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
        dateStyle: 'medium',
      }).format(new Date(workspace.trialEndsAt))
    : t('platformAdminNoExpiry');

  return (
    <Card className="space-y-4 p-5 text-start">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-semibold text-foreground">{workspace.name}</h2>
            <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
            <Badge variant="outline">{t(PLAN_LABELS[workspace.planTier])}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span dir="ltr" className="font-mono">
              /{workspace.slug}
            </span>
            {workspace.ownerEmail ? (
              <span>
                {t('platformAdminOwnerLabel')}: <LtrLine>{workspace.ownerEmail}</LtrLine>
              </span>
            ) : null}
            <span>
              {t('platformAdminTrialLabel')}:{' '}
              <strong className="text-foreground">{expiryText}</strong>
            </span>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant={isSuspended ? 'primary' : 'destructive'}
          disabled={busy}
          onClick={() => onRequestToggleStatus(workspace)}
        >
          {isSuspended ? t('platformAdminActivateBtn') : t('platformAdminSuspendBtn')}
        </Button>
      </div>

      {/* Live Usage Counts */}
      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        <span className="rounded-sm border border-border bg-muted/40 px-2.5 py-1 tabular-nums">
          {t('platformAdminCountsMembers').replace('{count}', String(workspace.counts.members))}
        </span>
        <span className="rounded-sm border border-border bg-muted/40 px-2.5 py-1 tabular-nums">
          {t('platformAdminCountsSystems').replace(
            '{count}',
            String(workspace.counts.externalSystems),
          )}
        </span>
        <span className="rounded-sm border border-border bg-muted/40 px-2.5 py-1 tabular-nums">
          {t('platformAdminCountsActions').replace('{count}', String(workspace.counts.actions))}
        </span>
        <span className="rounded-sm border border-border bg-muted/40 px-2.5 py-1 tabular-nums">
          {t('platformAdminCountsKnowledge').replace(
            '{count}',
            String(workspace.counts.knowledgeEntries),
          )}
        </span>
        <span className="rounded-sm border border-border bg-muted/40 px-2.5 py-1 tabular-nums">
          {t('platformAdminCountsAi').replace(
            '{count}',
            String(workspace.counts.aiRequestsThisMonth),
          )}
        </span>
      </div>

      {/* Quick Plan & Trial Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
        <div className="w-48">
          <Listbox
            aria-label={`${t('platformAdminPlanLabel')} ${workspace.name}`}
            value={workspace.planTier}
            disabled={busy}
            onChange={(nextTier) => onUpdate(workspace.id, { planTier: nextTier })}
            options={[
              { value: PlanTier.Trial, label: t('planTierTrial') },
              { value: PlanTier.Starter, label: t('planTierStarter') },
              { value: PlanTier.Growth, label: t('planTierGrowth') },
              { value: PlanTier.Enterprise, label: t('planTierEnterprise') },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              onUpdate(workspace.id, {
                planTier: PlanTier.Trial,
                status: WorkspaceStatus.Active,
                extendTrialDays: 14,
              })
            }
          >
            {t('platformAdminExtend14')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              onUpdate(workspace.id, {
                planTier: PlanTier.Trial,
                status: WorkspaceStatus.Active,
                extendTrialDays: 30,
              })
            }
          >
            {t('platformAdminExtend30')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              onUpdate(workspace.id, {
                planTier: PlanTier.Trial,
                trialEndsAt: new Date(Date.now() - 60_000).toISOString(),
              })
            }
          >
            {t('platformAdminExpireNow')}
          </Button>
        </div>
      </div>
    </Card>
  );
}
