import { WorkspaceAccessState, type WorkspaceSummaryDto } from '@repix/contracts';
import type { ReactElement } from 'react';
import { Card } from '@/components/ui/card';
import { ClockCircleIcon, DangerCircleIcon } from '@/components/ui/icons';
import { UPGRADE_CONTACT_URL } from '@/lib/feature-flags';
import { useLocale } from '@/lib/i18n/locale-provider';

function buildUpgradeHref(workspace: WorkspaceSummaryDto): string {
  if (UPGRADE_CONTACT_URL.startsWith('https://wa.me/')) {
    const sep = UPGRADE_CONTACT_URL.includes('?') ? '&' : '?';
    const text = encodeURIComponent(
      `مرحباً، أرغب في ترقية مساحة عمل Repix: ${workspace.name} (${workspace.slug})`,
    );
    return `${UPGRADE_CONTACT_URL}${sep}text=${text}`;
  }
  return UPGRADE_CONTACT_URL;
}

export function WorkspaceTrialBanner({
  workspace,
}: {
  workspace: WorkspaceSummaryDto;
}): ReactElement | null {
  const { t } = useLocale();
  const state = workspace.accessState;

  if (state !== WorkspaceAccessState.TrialExpiring && state !== WorkspaceAccessState.TrialExpired) {
    return null;
  }

  const isExpired = state === WorkspaceAccessState.TrialExpired;
  const days = String(workspace.daysRemaining ?? 0);

  return (
    <section
      aria-label={
        isExpired ? t('trialExpiredTitle') : t('trialExpiringTitle').replace('{days}', days)
      }
      className={
        isExpired
          ? 'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-error/40 bg-error/10 px-4 py-3 text-start'
          : 'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-start'
      }
    >
      <div className="flex items-start gap-2.5">
        {isExpired ? (
          <DangerCircleIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-error" />
        ) : (
          <ClockCircleIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
        )}
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-foreground">
            {isExpired ? t('trialExpiredTitle') : t('trialExpiringTitle').replace('{days}', days)}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {isExpired ? t('trialExpiredDesc') : t('trialExpiringDesc')}
          </p>
        </div>
      </div>

      <a
        href={buildUpgradeHref(workspace)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-9 shrink-0 items-center justify-center rounded-sm bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
      >
        {t('upgradeContactCta')}
      </a>
    </section>
  );
}

export function WorkspaceSuspendedScreen({
  workspace,
}: {
  workspace: WorkspaceSummaryDto;
}): ReactElement {
  const { t } = useLocale();

  return (
    <div className="mx-auto max-w-xl py-10 text-start">
      <Card className="space-y-4 border-error/30 p-6">
        <div className="flex items-start gap-3">
          <DangerCircleIcon aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-error" />
          <div className="space-y-1.5">
            <h1 className="text-lg font-semibold text-foreground">
              {t('workspaceSuspendedTitle')}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t('workspaceSuspendedDesc')}
            </p>
            {workspace.statusReason ? (
              <p className="rounded-sm bg-muted/60 px-3 py-2 text-xs text-foreground">
                <span className="font-semibold">{t('workspaceSuspendedReasonLabel')}</span>{' '}
                {workspace.statusReason}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <a
            href={buildUpgradeHref(workspace)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center justify-center rounded-sm bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            {t('upgradeContactCta')}
          </a>
        </div>
      </Card>
    </div>
  );
}
