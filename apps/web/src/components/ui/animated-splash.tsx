import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { RepixMark } from '@/components/brand/repix-logo';
import { FlipFadeText } from '@/components/ui/flip-fade-text';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';

export interface AnimatedSplashProps {
  /** Whether initial application bootstrap has completed. */
  ready: boolean;
  children: ReactNode;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/**
 * Opening splash overlay inspired by native zoom-through app transitions:
 * - While `!ready`: vector `<RepixMark />` breathes smoothly alongside cycling status text.
 * - Once `ready`: pulls back briefly (anticipation) then zooms through the viewport while
 *   the live app settles in cleanly underneath.
 * - Under `prefers-reduced-motion`: gently fades out without scaling.
 */
export function AnimatedSplash({ ready, children }: AnimatedSplashProps): ReactElement {
  const { t } = useLocale();
  const [phase, setPhase] = useState<'loading' | 'exiting' | 'done'>(() =>
    ready ? 'done' : 'loading',
  );
  const [slowWake, setSlowWake] = useState(false);

  useEffect(() => {
    if (ready) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setSlowWake(true);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    if (!ready || phase !== 'loading') {
      return undefined;
    }
    const reduced = prefersReducedMotion();
    const startExit = window.setTimeout(() => {
      setPhase('exiting');
    }, 0);
    const finishExit = window.setTimeout(
      () => {
        setPhase('done');
      },
      reduced ? 180 : 700,
    );
    return () => {
      window.clearTimeout(startExit);
      window.clearTimeout(finishExit);
    };
  }, [ready, phase]);

  const isExiting = phase === 'exiting';
  const showOverlay = phase !== 'done';

  return (
    <div className="relative min-h-dvh w-full">
      <div className={cn('min-h-dvh w-full', isExiting && 'repix-splash-app-enter')}>
        {children}
      </div>

      {showOverlay ? (
        <div
          aria-hidden={isExiting}
          className={cn(
            'fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-background p-6 text-center',
            isExiting ? 'repix-splash-cover-exit pointer-events-none' : 'pointer-events-auto',
          )}
        >
          <div className={isExiting ? 'repix-splash-logo-exit' : 'repix-splash-breathe'}>
            <RepixMark className="h-16" animate="assemble" decorative />
          </div>

          {!isExiting ? (
            <>
              <output aria-live="polite" className="text-sm font-medium text-muted-foreground">
                <FlipFadeText
                  words={[
                    t('loadingSession'),
                    t('motionBootWord1'),
                    t('motionBootWord2'),
                    t('motionBootWord3'),
                  ]}
                  intervalMs={2000}
                  textClassName="justify-center text-sm font-semibold tracking-wide text-muted-foreground"
                />
              </output>
              {slowWake ? (
                <p className="max-w-xs text-xs text-muted-foreground/80">
                  {t('loadingServerWakeHint')}
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
