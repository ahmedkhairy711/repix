import { useState, type ReactElement } from 'react';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  ArrowRightIcon,
  BoltIcon,
  CheckCircleIcon,
  CloseCircleIcon,
  NotebookBookmarkIcon,
  StarsMinimalisticIcon,
} from '@/components/ui/icons';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';

export interface QuickStartJourneyCardProps {
  workspaceId: string;
  approvedKnowledgeCount: number;
  connectedSystemsCount: number;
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
 * Clean editorial 3-step quick-start card that guides new users directly
 * to add knowledge, try Repix AI Assistant, and optionally connect their CRM.
 */
export function QuickStartJourneyCard({
  workspaceId,
  approvedKnowledgeCount,
  connectedSystemsCount,
}: QuickStartJourneyCardProps): ReactElement | null {
  const { t } = useLocale();
  const [dismissed, setDismissed] = useState<boolean>(() => isDismissedInStorage(workspaceId));

  if (dismissed) {
    return null;
  }

  const step1Done = approvedKnowledgeCount > 0;
  const step3Done = connectedSystemsCount > 0;

  const steps = [
    {
      num: '1',
      title: t('journeyStep1Title'),
      desc: t('journeyStep1Desc'),
      cta: t('journeyStep1Cta'),
      to: '/app/knowledge',
      done: step1Done,
      featured: false,
      icon: NotebookBookmarkIcon,
    },
    {
      num: '2',
      title: t('journeyStep2Title'),
      desc: t('journeyStep2Desc'),
      cta: t('journeyStep2Cta'),
      to: '/app/assistant',
      done: false,
      featured: true,
      icon: StarsMinimalisticIcon,
    },
    {
      num: '3',
      title: t('journeyStep3Title'),
      desc: t('journeyStep3Desc'),
      cta: t('journeyStep3Cta'),
      to: '/app/copilot',
      done: step3Done,
      featured: false,
      icon: BoltIcon,
    },
  ] as const;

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
        <div className="space-y-0.5 text-start">
          <p className="text-xs font-medium text-muted-foreground">{t('journeyBadge')}</p>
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

      <ol className="repix-enter-list mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <li
              key={step.num}
              className={cn(
                'flex flex-col justify-between gap-3 rounded-md border p-3.5 text-start transition-colors duration-200',
                step.featured
                  ? 'border-primary/40 bg-accent/25'
                  : 'border-border bg-background/60 hover:border-border/90',
              )}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex size-8 items-center justify-center rounded-sm',
                      step.done
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : step.featured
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
                  buttonVariants({ variant: step.featured ? 'primary' : 'outline', size: 'sm' }),
                  'w-full justify-between',
                )}
              >
                <span>{step.cta}</span>
                <ArrowRightIcon
                  aria-hidden="true"
                  className="repix-icon-nudge size-4 shrink-0 rtl:-scale-x-100"
                />
              </Link>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
