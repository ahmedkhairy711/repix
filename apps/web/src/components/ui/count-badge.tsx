import { cn } from '@/lib/utils';

export function formatCount(count: number): string {
  return count > 99 ? '99+' : String(count);
}

/** A small count pill; `label` names what is counted for screen readers. */
export function CountBadge({
  count,
  label,
  className,
}: {
  count: number;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-pill bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums',
        className,
      )}
    >
      {/* Keeps "99+" from reading as "+99" in Arabic. */}
      <bdi dir="ltr">{formatCount(count)}</bdi>
      <span className="sr-only"> {label}</span>
    </span>
  );
}
