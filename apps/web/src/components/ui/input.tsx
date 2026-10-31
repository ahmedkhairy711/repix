import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({ className, type = 'text', ...props }: InputProps) {
  return (
    <input
      type={type}
      className={cn(
        'flex h-11 w-full rounded-sm border border-input/80 bg-background/60 px-3.5 py-2 text-start text-sm text-foreground transition-colors placeholder:text-muted-foreground focus:border-primary focus:bg-card disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-error',
        className,
      )}
      {...props}
    />
  );
}
