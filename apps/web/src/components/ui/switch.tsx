import type { ReactElement } from 'react';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
}

/** On/off control. The thumb travels toward the reading end, so it mirrors in Arabic. */
export function Switch({
  checked,
  onChange,
  disabled = false,
  className,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}: SwitchProps): ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      disabled={disabled}
      onClick={() => {
        haptic('selection');
        onChange(!checked);
      }}
      className={cn(
        'repix-press relative inline-flex h-6 w-10 shrink-0 items-center rounded-pill p-0.5 transition-colors duration-(--duration-base) disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-primary' : 'bg-muted-foreground/30',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-5 rounded-pill bg-white shadow-sm transition-transform duration-(--duration-base) ease-(--ease-out-soft)',
          checked && 'translate-x-4 rtl:-translate-x-4',
        )}
      />
    </button>
  );
}
