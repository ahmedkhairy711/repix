import { useEffect, useState, type ReactElement } from 'react';
import { CheckIcon } from '@/components/ui/icons';
import { MotionGrid, type MotionGridState } from '@/components/ui/motion-grid';
import { ThinkingOrb, type ThinkingOrbState } from '@/components/ui/thinking-orb';
import { cn } from '@/lib/utils';

export interface AiStepItem {
  id: string;
  label: string;
  status: 'completed' | 'active' | 'pending';
  badgeText?: string;
}

export interface AiStepProgressStackProps {
  /** Active status banner or lookup description from SSE stream. */
  statusBanner?: string | null;
  /** Current UI locale (`'ar'` or `'en'`). */
  locale: 'ar' | 'en';
  /** Dark mode flag for ThinkingOrb tuning. */
  isDarkTheme?: boolean;
  /** Optional custom assistant name prefix. */
  assistantLabel?: string;
  className?: string;
}

function resolveMotionState(
  statusBanner: string | null | undefined,
  elapsedMs: number,
): {
  gridState: MotionGridState;
  orbState: ThinkingOrbState;
} {
  const text = (statusBanner ?? '').toLowerCase();
  if (text.includes('بحث') || text.includes('look') || text.includes('search')) {
    return { gridState: 'searching', orbState: 'searching' };
  }
  if (text.includes('جلب') || text.includes('جلس') || text.includes('fetch')) {
    return { gridState: 'syncing', orbState: 'connecting' };
  }
  if (elapsedMs < 700) {
    return { gridState: 'initializing', orbState: 'listening' };
  }
  return { gridState: 'busy', orbState: 'working' };
}

/**
 * Interactive step-by-step live AI thinking & progress tracker combining:
 * 1. Top live status bar with 5x5 `MotionGrid`, `ThinkingOrb`, morphing phase label, and live elapsed timer (`2.9s`).
 * 2. Stacked step pills (`ProgressStack`) with green completed checkmark badge (`تم`) and circular SVG progress ring around active step numbers (`2`).
 */
export function AiStepProgressStack({
  statusBanner,
  locale,
  isDarkTheme = false,
  assistantLabel,
  className,
}: AiStepProgressStackProps): ReactElement {
  const isAr = locale === 'ar';
  const [elapsedMs, setElapsedMs] = useState(100);

  useEffect(() => {
    const startTime = Date.now();
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - startTime);
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  const totalSeconds = (elapsedMs / 1000).toFixed(1);
  const step2Seconds = (Math.max(100, elapsedMs - 600) / 1000).toFixed(1);
  const step1Done = elapsedMs >= 650 || Boolean(statusBanner);

  const { gridState, orbState } = resolveMotionState(statusBanner, elapsedMs);

  const headerTitle = assistantLabel ?? (isAr ? 'مساعد Repix يفكّر' : 'Repix AI is thinking');
  const doneBadge = isAr ? 'تم' : 'Done';
  const step1Label = isAr ? 'فهم طلبك' : 'Understanding your request';
  const step2Label =
    statusBanner ??
    (isAr ? 'تحديد التغييرات والبحث في البيانات' : 'Checking records & preparing changes');

  const steps: readonly AiStepItem[] = [
    {
      id: 'understand',
      label: step1Label,
      status: step1Done ? 'completed' : 'active',
      badgeText: doneBadge,
    },
    ...(step1Done
      ? [
          {
            id: 'analyze',
            label: step2Label,
            status: 'active' as const,
          },
        ]
      : []),
  ];

  return (
    <div aria-live="polite" className={cn('space-y-2 py-1', className)}>
      {/* Live dot-matrix + ThinkingOrb header row with live elapsed timer (matches Image 3) */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
          <MotionGrid state={gridState} />
          <ThinkingOrb state={orbState} size={20} dark={isDarkTheme} />
          <span>{headerTitle}</span>
        </div>
        <span
          dir="ltr"
          className="font-mono text-xs font-medium text-muted-foreground tabular-nums"
        >
          {totalSeconds}s
        </span>
      </div>

      {/* Stacked step pills (matches Image 2) */}
      <div className="space-y-1.5">
        {steps.map((step, index) => {
          const stepNumber = index + 1;
          const isCompleted = step.status === 'completed';

          return (
            <div
              key={step.id}
              className={cn(
                'flex items-center justify-between gap-3 rounded-full border px-3.5 py-2 text-xs transition-all duration-300',
                isCompleted
                  ? 'border-border/60 bg-muted/35 text-foreground'
                  : 'border-primary/25 bg-card text-foreground shadow-2xs',
              )}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                {isCompleted ? (
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success text-white shadow-2xs">
                    <CheckIcon aria-hidden="true" className="size-3.5" />
                  </span>
                ) : (
                  <span className="relative flex size-6 shrink-0 items-center justify-center">
                    <svg
                      viewBox="0 0 28 28"
                      className=" absolute inset-0 size-full -rotate-90 animate-spin"
                      style={{ animationDuration: '2.2s' }}
                    >
                      <circle
                        cx="14"
                        cy="14"
                        r="11.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        className="text-border"
                      />
                      <circle
                        cx="14"
                        cy="14"
                        r="11.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeDasharray="24 48"
                        className="text-foreground"
                      />
                    </svg>
                    <span className="text-[11px] font-bold text-foreground tabular-nums">
                      {String(stepNumber)}
                    </span>
                  </span>
                )}
                <span className="truncate font-semibold">{step.label}</span>
              </div>

              {isCompleted ? (
                <span className="inline-flex shrink-0 items-center rounded-full bg-success/15 px-2.5 py-0.5 text-[11px] font-semibold text-success">
                  {step.badgeText ?? doneBadge}
                </span>
              ) : (
                <span
                  dir="ltr"
                  className="shrink-0 font-mono text-[11px] font-medium text-muted-foreground tabular-nums"
                >
                  {stepNumber === 1 ? `${totalSeconds}s` : `${step2Seconds}s`}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
