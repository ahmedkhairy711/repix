import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes, MouseEvent } from 'react';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'repix-press inline-flex items-center justify-center gap-2 rounded-sm text-sm font-medium transition-[background-color,border-color,color,box-shadow,filter,transform] duration-(--duration-base) ease-(--ease-out-soft) disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-primary-foreground hover:shadow-sm hover:brightness-95 dark:hover:brightness-110',
        secondary: 'bg-secondary text-secondary-foreground hover:brightness-95',
        outline:
          'border border-border bg-card text-foreground hover:border-primary/40 hover:bg-muted',
        destructive: 'bg-destructive text-destructive-foreground hover:brightness-95',
        ghost: 'text-foreground hover:bg-muted',
      },
      size: {
        sm: 'h-9 px-3 text-xs',
        md: 'h-10 px-4',
        lg: 'h-12 px-5 text-base',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export function Button({
  className,
  variant,
  size,
  type = 'button',
  onClick,
  ...props
}: ButtonProps) {
  function handleClick(event: MouseEvent<HTMLButtonElement>): void {
    haptic('tap');
    onClick?.(event);
  }

  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      onClick={handleClick}
      {...props}
    />
  );
}
