import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';
import { fieldDirection } from './field-direction';

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({ className, type = 'text', dir, ...props }: InputProps) {
  const direction = fieldDirection(dir, props.value);
  return (
    <input
      type={type}
      dir={direction.dir}
      className={cn(
        'flex h-11 w-full rounded-sm border border-input bg-card px-3.5 py-2 text-start text-sm text-foreground transition-[border-color,box-shadow] duration-(--duration-base) placeholder:text-muted-foreground hover:border-muted-foreground/50 focus:border-primary disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-error',
        direction.alignClass,
        className,
      )}
      {...props}
    />
  );
}
