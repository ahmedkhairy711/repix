import type { Ref, TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';
import { fieldDirection } from './field-direction';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  ref?: Ref<HTMLTextAreaElement>;
}

/** Multi-line counterpart of `Input`, with the same border, radius, and states. */
export function Textarea({ className, ref, dir, ...props }: TextareaProps) {
  const direction = fieldDirection(dir, props.value);
  return (
    <textarea
      ref={ref}
      dir={direction.dir}
      className={cn(
        'flex w-full rounded-sm border border-input bg-card px-3.5 py-2.5 text-start text-sm text-foreground transition-[border-color,box-shadow] duration-(--duration-base) placeholder:text-muted-foreground hover:border-muted-foreground/50 focus:border-primary disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-error',
        direction.alignClass,
        className,
      )}
      {...props}
    />
  );
}
