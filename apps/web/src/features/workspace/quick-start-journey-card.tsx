import { useState, type ReactElement } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  ArrowRightIcon,
  BoltIcon,
  ChatSquareCodeIcon,
  CheckCircleIcon,
  CloseCircleIcon,
  NotebookBookmarkIcon,
  StarsMinimalisticIcon,
} from '@/components/ui/icons';
import { ProgressBar } from '@/components/ui/progress-bar';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';

export interface QuickStartJourneyCardProps {
  workspaceId: string;
  approvedKnowledgeCount: number;
  connectedSystemsCount: number;
  enabledActionsCount?: number;
  executionsWindow?: number;
}

function dismissKey(workspaceId: string): string {
  return `repix.quickstart.dismissed.${workspaceId}`;
}

function isDismissedInStorage(workspaceId: string): boolean {
  try {
    return window.localStorage.getItem(dismissKey(workspaceId)) === '1';
  } catch {
    return false;
  }
}

/**
 * Interactive 4-step B2B onboarding checklist backed by live workspace telemetry:
 * 1) Approve Knowledge -> 2) Connect CRM -> 3) Import/Enable Action -> 4) Run AI Assistant.
 */
export function QuickStartJourneyCard({
  workspaceId,
  approvedKnowledgeCount,
  connectedSystemsCount,
  enabledActionsCount = 0,
  executionsWindow = 0,
}: QuickStartJourneyCardProps): ReactElement | null {
  const { t } = useLocale();
  const [dismissed, setDismissed] = useState<boolean>(() => isDismissedInStorage(workspaceId));

  if (dismissed) {
    return null;
  }

  const rawSteps = [
    {
      num: '1',
      title: t('journeyStep1Title'),
      desc: t('journeyStep1Desc'),
      cta: t('journeyStep1Cta'),
      to: '/app/knowledge',
      done: approvedKnowledgeCount > 0,
      icon: NotebookBookmarkIcon,
    },
    {
      num: '2',
      title: t('journeyStep2Title'),
      desc: t('journeyStep2Desc'),
      cta: t('journeyStep2Cta'),
      to: '/app/copilot',
      done: connectedSystemsCount > 0,
      icon: BoltIcon,
    },
    {
      num: '3',
      title: t('journeyStep3Title'),
      desc: t('journeyStep3Desc'),
      cta: t('journeyStep3Cta'),
      to: '/app/copilot',
      done: enabledActionsCount > 0,
      icon: StarsMinimalisticIcon,
    },
    {
      num: '4',
      title: t('journeyStep4Title'),
      desc: t('journeyStep4Desc'),
      cta: t('journeyStep4Cta'),
      to: '/app/assistant',
      done: executionsWindow > 0,
      icon: ChatSquareCodeIcon,
    },
  ] as const;

  const firstIncompleteIndex = rawSteps.findIndex((step) => !step.done);
  const doneCount = rawSteps.filter((step) => step.done).length;
  const allDone = doneCount === rawSteps.length;

  const handleDismiss = (): void => {
    haptic('tap');
    setDismissed(true);
    try {
      window.localStorage.setItem(dismissKey(workspaceId), '1');
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  };

  return (
    <Card className="repix-enter border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 text-start">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-medium text-muted-foreground">{t('journeyBadge')}</p>
            <Badge variant={allDone ? 'success' : 'outline'}>
              {allDone
                ? t('journeyCompleteBadge')
                : t('journeyProgressLabel')
                    .replace('{done}', String(doneCount))
                    .replace('{total}', String(rawSteps.length))}
            </Badge>
          </div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            {`${t('journeyTitlePrefix')} ${t('journeyTitleHighlight')}`}
          </h2>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label={t('journeyDismiss')}
          title={t('journeyDismiss')}
          className="inline-flex items-center gap-1 rounded-sm px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <CloseCircleIcon aria-hidden="true" className="size-4" />
          <span className="hidden sm:inline">{t('journeyDismiss')}</span>
        </button>
      </div>

      <div className="mt-3">
        <ProgressBar
          value={doneCount}
          max={rawSteps.length}
          label={t('journeyProgressLabel')
            .replace('{done}', String(doneCount))
            .replace('{total}', String(rawSteps.length))}
        />
      </div>

      <ol className="repix-enter-list mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {rawSteps.map((step, index) => {
          const Icon = step.icon;
          const isNextUp = index === firstIncompleteIndex;
          return (
            <li
              key={step.num}
              className={cn(
                'flex flex-col justify-between gap-3 rounded-md border p-3.5 text-start transition-colors duration-200',
                step.done
                  ? 'border-success/35 bg-success/[0.04]'
                  : isNextUp
                    ? 'border-primary/50 bg-accent/25 ring-1 ring-primary/20'
                    : 'border-border bg-background/60 hover:border-border/90',
              )}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex size-8 items-center justify-center rounded-sm',
                      step.done
                        ? 'bg-success/15 text-success'
                        : isNextUp
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-foreground',
                    )}
                  >
                    {step.done ? (
                      <CheckCircleIcon aria-hidden="true" className="size-4" />
                    ) : (
                      <Icon aria-hidden="true" className="size-4" />
                    )}
                  </span>
                  <span className="font-mono text-[11px] font-medium text-muted-foreground tabular-nums">
                    {`0${step.num}`}
                  </span>
                </div>
                <p className="text-sm font-semibold text-foreground">{step.title}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">{step.desc}</p>
              </div>

              <Link
                to={step.to}
                onClick={() => haptic('tap')}
                className={cn(
                  buttonVariants({
                    variant: isNextUp ? 'primary' : 'outline',
                    size: 'sm',
                  }),
                  'w-full justify-between',
                )}
              >
                <span>{step.cta}</span>
                <ArrowRightIcon
                  aria-hidden="true"
                  className="repix-icon-nudge size-3.5 shrink-0 rtl:-scale-x-100"
                />
              </Link>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
