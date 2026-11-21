import { useState, type ReactElement } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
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
import { HighlightText } from '@/components/ui/motion-text';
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
 * Guided 3-step first-run experience that takes new users by the hand
 * from zero setup straight to their first live AI Assistant answer.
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
    <Card className="repix-enter relative overflow-hidden border-primary/25 bg-gradient-to-br from-card via-card to-accent/35 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 text-start">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-primary/35 text-primary">
              <StarsMinimalisticIcon aria-hidden="true" className="size-3.5" />
              <span>{t('journeyBadge')}</span>
            </Badge>
          </div>
          <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
            <span>{t('journeyTitlePrefix')} </span>
            <HighlightText>{t('journeyTitleHighlight')}</HighlightText>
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
                'group flex flex-col justify-between gap-3 rounded-md border p-3.5 text-start transition-all duration-300 hover:-translate-y-0.5',
                step.featured
                  ? 'border-primary/40 bg-card shadow-xs hover:border-primary/70'
                  : 'border-border/75 bg-card/85 hover:border-primary/35',
              )}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex size-8 items-center justify-center rounded-sm text-xs font-semibold',
                      step.done
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : step.featured
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-accent text-primary',
                    )}
                  >
                    {step.done ? (
                      <CheckCircleIcon aria-hidden="true" className="size-4" />
                    ) : (
                      <Icon aria-hidden="true" className="size-4" />
                    )}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-muted-foreground tabular-nums">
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
                  step.featured
                    ? 'repix-animated-btn-beam inline-flex h-9 items-center justify-center gap-1.5 rounded-sm px-3 text-xs font-semibold transition-transform active:scale-[0.98]'
                    : buttonVariants({ variant: 'outline', size: 'sm' }),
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
