import { useId, useState, type ReactElement } from 'react';
import { InfoCircleIcon } from '@/components/ui/icons';
import { cn } from '@/lib/utils';

/**
 * A short explanation behind an info icon, for fields that need it. Opens on hover, focus, or
 * tap; Escape closes it. Use sparingly: most fields should explain themselves through their label.
 */
export function InfoTip({ label, children }: { label: string; children: string }): ReactElement {
  const tipId = useId();
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex align-middle">
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? tipId : undefined}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
          }
        }}
        className="repix-press inline-flex size-5 items-center justify-center rounded-pill text-muted-foreground transition-colors duration-(--duration-base) hover:text-foreground"
      >
        <InfoCircleIcon aria-hidden="true" className="size-4" />
      </button>
      <span
        id={tipId}
        role="tooltip"
        className={cn(
          'repix-pop absolute start-0 bottom-full z-30 mb-1.5 w-64 max-w-[70vw] rounded-xs bg-popover px-3 py-2 text-xs font-normal text-popover-foreground shadow-md',
          open ? 'block' : 'hidden',
        )}
      >
        {children}
      </span>
    </span>
  );
}
