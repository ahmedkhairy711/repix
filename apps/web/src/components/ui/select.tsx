import type { SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export function Select({ className, ...props }: SelectProps) {
  return (
    <select
      className={cn(
        'flex h-11 w-full rounded-sm border border-input/80 bg-background/60 px-3.5 py-2 text-start text-sm text-foreground transition-colors focus:border-primary focus:bg-card disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-error',
        className,
      )}
      {...props}
    />
  );
}
