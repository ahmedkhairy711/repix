import { cn } from '@/lib/utils';

interface RepixLogoProps {
  className?: string;
  /** Show the "Repix" wordmark next to the mark. */
  withWordmark?: boolean;
}

/**
 * Provisional Pixel-R mark matching Brand Identity System v1.0.
 * Final vector geometry is tracked in docs/product/decisions.md — replace paths, keep the API.
 */
export function RepixLogo({ className, withWordmark = true }: RepixLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <RepixMark className="h-full w-auto" decorative={withWordmark} />
      {withWordmark && (
        <span className="text-[1.75em] leading-none font-bold tracking-tight text-secondary-foreground">
          Repix
        </span>
      )}
    </span>
  );
}

interface RepixMarkProps {
  className?: string;
  /** Hide from assistive tech when accompanied by a visible wordmark. */
  decorative?: boolean;
}

export function RepixMark({ className, decorative = false }: RepixMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden={decorative ? 'true' : undefined}
      xmlns="http://www.w3.org/2000/svg"
    >
      {!decorative && <title>Repix</title>}
      <rect x="4" y="4" width="3.8" height="3.8" rx="1" fill="var(--color-purple-500)" />
      <rect x="1.5" y="10.1" width="3.8" height="3.8" rx="1" fill="var(--color-purple-300)" />
      <rect x="4" y="16.2" width="3.8" height="3.8" rx="1" fill="var(--color-purple-500)" />
      <path
        fill="var(--color-purple-500)"
        fillRule="evenodd"
        d="M9.5 4h5.7a5.3 5.3 0 0 1 2.45 10l3.35 6h-4.4l-2.95-5.4H9.5v-3.5h5.3a1.8 1.8 0 0 0 0-3.6H9.5V4Z"
      />
    </svg>
  );
}
