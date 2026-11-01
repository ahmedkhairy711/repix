import type { HTMLAttributes, ReactElement } from 'react';
import { cn } from '@/lib/utils';
import { CheckCircleIcon, DangerCircleIcon, InfoCircleIcon } from './icons';

type AlertVariant = 'error' | 'success' | 'info';

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
}

const VARIANT_STYLES: Record<AlertVariant, string> = {
  error: 'repix-shake border-error/40 bg-error/10 text-foreground',
  success: 'repix-enter border-success/40 bg-success/10 text-foreground',
  info: 'repix-enter border-info/40 bg-info/10 text-foreground',
};

function renderVariantIcon(variant: AlertVariant): ReactElement {
  if (variant === 'error') {
    return <DangerCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-error" />;
  }
  if (variant === 'success') {
    return <CheckCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />;
  }
  return <InfoCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-info" />;
}

export function Alert({ variant = 'info', className, children, ...props }: AlertProps) {
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 rounded-sm border px-3.5 py-2.5 text-start text-sm',
        VARIANT_STYLES[variant],
        className,
      )}
      {...props}
    >
      {renderVariantIcon(variant)}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
