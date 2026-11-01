import { cn } from '@/lib/utils';

/**
 * A labelled progress bar. A native `<progress>` carries the value for assistive tech; the
 * visible bar grows in on first paint and holds still under reduced motion.
 */
export function ProgressBar({
  value,
  max,
  label,
  className,
}: {
  value: number;
  max: number;
  label: string;
  className?: string;
}) {
  const clamped = Math.min(value, max);
  const percent = max > 0 ? Math.round((clamped / max) * 100) : 0;
  return (
    <div className={cn('relative', className)}>
      <progress value={clamped} max={max} aria-label={label} className="sr-only" />
      <div aria-hidden="true" className="h-2 w-full overflow-hidden rounded-pill bg-muted">
        <div
          className="repix-progress-fill h-full rounded-pill bg-primary transition-[width] duration-(--duration-slow) ease-(--ease-out-soft)"
          style={{ width: `${String(percent)}%` }}
        />
      </div>
    </div>
  );
}
