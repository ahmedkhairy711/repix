import { TenantRole } from '@repix/contracts';
import type { OnboardingStepKey, WorkspaceSummaryDto } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Link } from 'react-router';
import { ConversationFlowFigure } from '@/components/brand/conversation-flow-figure';
import { AgentPipelineCard } from '@/components/ui/agent-pipeline-card';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ArrowRightIcon,
  BuildingsIcon,
  ChatRoundDotsIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockCircleIcon,
  type HomeSmileIcon,
  NotebookBookmarkIcon,
  RestartIcon,
  UsersGroupRoundedIcon,
} from '@/components/ui/icons';
import { ProgressBar } from '@/components/ui/progress-bar';
import { useAuth } from '@/features/auth/auth-provider';
import { OpenStatusLabel } from '@/features/business/open-status-label';
import { useOnboardingStatus } from '@/features/business/use-onboarding-status';
import { MESSAGING_CHANNELS_ENABLED } from '@/lib/feature-flags';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { WorkspaceAnalyticsGrid } from './workspace-analytics-grid';

interface StepMeta {
  titleKey: MessageKey;
  descKey: MessageKey;
  icon: typeof HomeSmileIcon;
  to: string;
}

const STEP_META: Record<OnboardingStepKey, StepMeta> = {
  profile: {
    titleKey: 'stepProfileTitle',
    descKey: 'stepProfileDesc',
    icon: BuildingsIcon,
    to: '/app/settings/business',
  },
  hours: {
    titleKey: 'stepHoursTitle',
    descKey: 'stepHoursDesc',
    icon: ClockCircleIcon,
    to: '/app/settings/business#hours',
  },
  team: {
    titleKey: 'stepTeamTitle',
    descKey: 'stepTeamDesc',
    icon: UsersGroupRoundedIcon,
    to: '/app/team',
  },
  channels: {
    titleKey: 'stepChannelsTitle',
    descKey: 'stepChannelsDesc',
    icon: ChatRoundDotsIcon,
    to: '/app/settings/channels',
  },
  knowledge: {
    titleKey: 'stepKnowledgeTitle',
    descKey: 'stepKnowledgeDesc',
    icon: NotebookBookmarkIcon,
    to: '/app/knowledge',
  },
};

export function WorkspaceOverviewPage(): ReactElement | null {
  const { session } = useAuth();
  const { t } = useLocale();
  const [retrySeed, setRetrySeed] = useState(0);
  const activeWorkspace = session?.activeWorkspace;

  if (!session || !activeWorkspace) {
    return null;
  }

  if (!MESSAGING_CHANNELS_ENABLED) {
    return (
      <div className="space-y-4">
        <WorkspaceAnalyticsGrid workspaceId={activeWorkspace.id} />

        <section className="grid grid-cols-1 items-center gap-6 rounded-lg bg-navy-950 p-6 text-start text-white sm:p-8 lg:grid-cols-5">
          <div className="space-y-4 lg:col-span-3">
            <p className="truncate text-sm font-medium text-slate-300">{activeWorkspace.name}</p>
            <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
              {t('workspaceReadyHeading')}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              {t('workspaceReadyBodyAi')}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/app/assistant"
                onClick={() => haptic('tap')}
                className={cn(
                  buttonVariants({ variant: 'primary', size: 'lg' }),
                  'h-auto min-h-11 bg-white py-2 text-navy-950 dark:bg-white dark:text-navy-950',
                )}
              >
                <span>{t('navAssistant')}</span>
                <ArrowRightIcon
                  aria-hidden="true"
                  className="repix-icon-nudge size-5 shrink-0 rtl:-scale-x-100"
                />
              </Link>
              <Link
                to="/app/copilot"
                onClick={() => haptic('tap')}
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'lg' }),
                  'h-auto min-h-11 border-white/25 bg-white/5 py-2 text-white hover:bg-white/10',
                )}
              >
                <span>{t('navCopilotStudio')}</span>
              </Link>
            </div>
          </div>
          <div className="lg:col-span-2">
            <AgentPipelineCard variant="dark" className="w-full" />
          </div>
        </section>
      </div>
    );
  }

  return (
    <OverviewContent
      key={`${activeWorkspace.id}:${String(retrySeed)}`}
      workspace={activeWorkspace}
      t={t}
      onRetry={() => setRetrySeed((seed) => seed + 1)}
    />
  );
}

function OverviewContent({
  workspace,
  t,
  onRetry,
}: {
  workspace: WorkspaceSummaryDto;
  t: (key: MessageKey) => string;
  onRetry: () => void;
}): ReactElement {
  const { status, failed } = useOnboardingStatus(workspace.id);

  const canEdit = workspace.role === TenantRole.Owner || workspace.role === TenantRole.Admin;
  const visibleSteps = status
    ? status.steps.filter((step) => MESSAGING_CHANNELS_ENABLED || step.key !== 'channels')
    : [];
  const availableCount = status
    ? MESSAGING_CHANNELS_ENABLED
      ? status.availableCount
      : visibleSteps.filter((step) => step.status !== 'coming_soon').length
    : 0;
  const doneCount = status
    ? MESSAGING_CHANNELS_ENABLED
      ? status.doneCount
      : visibleSteps.filter((step) => step.status === 'done').length
    : 0;
  const nextStep = visibleSteps.find((step) => step.status === 'todo');
  const isComplete = status !== null && doneCount === availableCount;
  const nextMeta = nextStep ? STEP_META[nextStep.key] : null;
  const progressPercent = availableCount > 0 ? Math.round((doneCount / availableCount) * 100) : 0;

  return (
    <div className="space-y-4">
      <WorkspaceAnalyticsGrid workspaceId={workspace.id} />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-5 lg:gap-4">
        <section className="flex flex-col justify-between gap-10 rounded-lg bg-navy-950 p-6 text-start text-white sm:p-8 lg:col-span-2">
          <div>
            <p className="truncate text-sm font-medium text-slate-300">{workspace.name}</p>
            <h1 className="mt-3 text-4xl leading-tight font-semibold tracking-tight text-balance">
              {t('workspaceReadyHeading')}
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              {isComplete
                ? t(
                    MESSAGING_CHANNELS_ENABLED
                      ? 'onboardingCompleteBody'
                      : 'onboardingCompleteBodyAi',
                  )
                : t(MESSAGING_CHANNELS_ENABLED ? 'workspaceReadyBody' : 'workspaceReadyBodyAi')}
            </p>
            {status?.workingHours ? (
              <OpenStatusLabel
                hours={status.workingHours}
                timezone={workspace.timezone}
                className="mt-4 text-slate-300"
              />
            ) : null}
          </div>

          {MESSAGING_CHANNELS_ENABLED ? (
            <ConversationFlowFigure
              label={t('heroFigureLabel')}
              markVariant="inverted"
              className="repix-flow mx-auto max-w-sm"
            />
          ) : (
            <AgentPipelineCard variant="dark" className="w-full" />
          )}

          {canEdit && nextMeta ? (
            <Link
              to={nextMeta.to}
              onClick={() => haptic('tap')}
              className={cn(
                buttonVariants({ variant: 'primary', size: 'lg' }),
                'h-auto min-h-12 self-start bg-white py-2 text-navy-950 dark:bg-white dark:text-navy-950',
              )}
            >
              <span>{t(nextMeta.titleKey)}</span>
              <ArrowRightIcon
                aria-hidden="true"
                className="repix-icon-nudge size-5 shrink-0 rtl:-scale-x-100"
              />
            </Link>
          ) : !MESSAGING_CHANNELS_ENABLED ? (
            <Link
              to="/app/assistant"
              onClick={() => haptic('tap')}
              className={cn(
                buttonVariants({ variant: 'primary', size: 'lg' }),
                'h-auto min-h-12 self-start bg-white py-2 text-navy-950 dark:bg-white dark:text-navy-950',
              )}
            >
              <span>{t('navAssistant')}</span>
              <ArrowRightIcon
                aria-hidden="true"
                className="repix-icon-nudge size-5 shrink-0 rtl:-scale-x-100"
              />
            </Link>
          ) : null}
        </section>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>{t('onboardingHeading')}</CardTitle>
            {status ? (
              <p className="text-sm font-semibold text-primary tabular-nums">
                <bdi dir="ltr">{`${String(progressPercent)}%`}</bdi>
              </p>
            ) : null}
          </CardHeader>
          {status ? (
            <div className="mt-3 space-y-2">
              <ProgressBar value={doneCount} max={availableCount} label={t('onboardingHeading')} />
              <p className="text-xs text-muted-foreground tabular-nums">
                {t('onboardingProgress')
                  .replace('{done}', String(doneCount))
                  .replace('{total}', String(availableCount))}
              </p>
            </div>
          ) : null}

          {failed ? (
            <div className="mt-4 space-y-3">
              <Alert variant="error">{t('onboardingLoadError')}</Alert>
              <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
                <span>{t('retryAction')}</span>
              </Button>
            </div>
          ) : !status ? (
            <div aria-hidden="true" className="mt-4 space-y-5">
              {[0, 1, 2, 3, 4].map((row) => (
                <div key={row} className="flex items-center gap-3.5">
                  <div className="repix-skeleton size-10 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="repix-skeleton h-3.5 w-48 max-w-full" />
                    <div className="repix-skeleton h-3 w-64 max-w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <ol className="repix-enter-list mt-5">
              {visibleSteps.map((step, index) => {
                const meta = STEP_META[step.key];
                const isNext = step.key === nextStep?.key;
                const isLast = index === visibleSteps.length - 1;
                const Icon = meta.icon;
                return (
                  <li key={step.key} className="relative flex gap-4 pb-6 last:pb-0">
                    {isLast ? null : (
                      <span
                        aria-hidden="true"
                        className={cn(
                          'absolute start-[1.1875rem] top-11 bottom-1 w-0.5 rounded-pill',
                          step.status === 'done' ? 'bg-primary' : 'bg-border',
                        )}
                      />
                    )}

                    <span
                      className={cn(
                        'relative inline-flex size-10 shrink-0 items-center justify-center rounded-pill text-sm font-semibold tabular-nums transition-colors duration-(--duration-base)',
                        step.status === 'done' && 'bg-primary text-primary-foreground',
                        isNext &&
                          'repix-step-current bg-secondary text-primary ring-2 ring-primary',
                        step.status === 'todo' &&
                          !isNext &&
                          'border-2 border-border text-muted-foreground',
                        step.status === 'coming_soon' &&
                          'border-2 border-dashed border-border text-muted-foreground',
                      )}
                    >
                      {step.status === 'done' ? (
                        <CheckIcon aria-hidden="true" className="repix-icon-success size-5" />
                      ) : step.status === 'coming_soon' ? (
                        <Icon aria-hidden="true" className="size-5" />
                      ) : (
                        <span aria-hidden="true">{index + 1}</span>
                      )}
                    </span>

                    <div
                      className={cn(
                        'min-w-0 flex-1 pt-1',
                        isNext && 'rounded-md border border-primary/20 bg-accent p-4 pt-3',
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p
                          className={cn(
                            'text-sm font-semibold',
                            step.status === 'coming_soon'
                              ? 'text-muted-foreground'
                              : 'text-foreground',
                            step.status === 'done' && 'text-muted-foreground',
                          )}
                        >
                          {t(meta.titleKey)}
                        </p>
                        {step.status === 'done' ? (
                          <Badge variant="success" className="shrink-0">
                            <CheckCircleIcon aria-hidden="true" className="size-3.5" />
                            {t('setupDoneLabel')}
                          </Badge>
                        ) : step.status === 'coming_soon' ? (
                          <Badge variant="outline" className="shrink-0">
                            <ClockCircleIcon aria-hidden="true" className="size-3.5" />
                            {t('setupLaterLabel')}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-sm text-muted-foreground">{t(meta.descKey)}</p>

                      {isNext && canEdit ? (
                        <Link
                          to={meta.to}
                          onClick={() => haptic('tap')}
                          className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'mt-3')}
                        >
                          <span>{t('onboardingStartStep')}</span>
                          <ArrowRightIcon
                            aria-hidden="true"
                            className="repix-icon-nudge size-4 rtl:-scale-x-100"
                          />
                        </Link>
                      ) : null}
                      {step.status === 'todo' && !isNext && canEdit ? (
                        <Link
                          to={meta.to}
                          onClick={() => haptic('tap')}
                          className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                          <span>{t('onboardingStartStep')}</span>
                          <ArrowRightIcon
                            aria-hidden="true"
                            className="size-3.5 rtl:-scale-x-100"
                          />
                        </Link>
                      ) : null}
                      {step.status === 'todo' && !canEdit ? (
                        <p className="mt-1.5 text-xs font-medium text-muted-foreground">
                          {t('onboardingNotStarted')}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
