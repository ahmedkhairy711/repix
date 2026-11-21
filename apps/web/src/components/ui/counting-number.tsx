import { useEffect, useState, type ReactElement } from 'react';
import { cn } from '@/lib/utils';

export interface CountingNumberProps {
  /** Target numeric value to animate towards. */
  value: number;
  /** Duration of the count animation in milliseconds (default: 650). */
  durationMs?: number;
  className?: string;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/**
 * Smooth ease-out animated KPI counter inspired by Animate UI `CountingNumber`.
 * Immediately renders the target value under `prefers-reduced-motion` or when target is 0.
 */
export function CountingNumber({
  value,
  durationMs = 650,
  className,
}: CountingNumberProps): ReactElement {
  const [display, setDisplay] = useState<number>(() =>
    prefersReducedMotion() || value <= 0 ? value : 0,
  );

  useEffect(() => {
    if (prefersReducedMotion() || value <= 0) {
      const id = window.requestAnimationFrame(() => setDisplay(value));
      return () => window.cancelAnimationFrame(id);
    }

    let rafId = 0;
    const startTime = performance.now();
    const tick = (now: number): void => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Cubic ease-out for snappy settle
      const eased = 1 - (1 - progress) ** 3;
      setDisplay(Math.round(eased * value));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [durationMs, value]);

  return <span className={cn('tabular-nums', className)}>{String(display)}</span>;
}
