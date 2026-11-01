import type { LabelHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  htmlFor: string;
  /** Shows the required mark; the control itself carries `required` for assistive tech. */
  required?: boolean;
}

export function Label({ className, htmlFor, children, required, ...props }: LabelProps) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn(
        'block text-start text-sm font-medium text-foreground',
        // Drawn by CSS so the label's text, and so its accessible name, stays the plain label.
        required && "after:ms-0.5 after:text-error after:content-['*']",
        className,
      )}
      {...props}
    >
      {children}
    </label>
  );
}
