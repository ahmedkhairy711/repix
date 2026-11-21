import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes, MouseEvent, PointerEvent } from 'react';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'repix-btn-liquid inline-flex cursor-pointer items-center justify-center gap-2 rounded-sm text-sm font-medium whitespace-nowrap select-none transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-out disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-primary-foreground [--btn-ink:color-mix(in_oklab,var(--primary)_82%,black)] dark:[--btn-ink:color-mix(in_oklab,var(--primary)_80%,white)] hover:shadow-[0_10px_24px_-12px_color-mix(in_oklab,var(--primary)_70%,transparent)]',
        secondary:
          'bg-secondary text-secondary-foreground [--btn-ink:color-mix(in_oklab,var(--secondary)_88%,var(--foreground))]',
        outline:
          'border border-border bg-card text-foreground [--btn-ink:var(--foreground)] hover:border-foreground hover:text-background hover:shadow-[0_10px_22px_-14px_rgb(0_0_0/0.35)]',
        destructive:
          'bg-destructive text-destructive-foreground [--btn-ink:color-mix(in_oklab,var(--destructive)_82%,black)] hover:shadow-[0_10px_22px_-12px_color-mix(in_oklab,var(--destructive)_65%,transparent)]',
        ghost: 'text-foreground [--btn-ink:var(--muted)]',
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

function syncPointerOrigin(event: PointerEvent<HTMLButtonElement>): void {
  if (event.pointerType === 'touch') {
    return;
  }
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return;
  }
  const x = Math.min(rect.width, Math.max(0, event.clientX - rect.left));
  const y = Math.min(rect.height, Math.max(0, event.clientY - rect.top));
  el.style.setProperty('--btn-x', `${x.toFixed(1)}px`);
  el.style.setProperty('--btn-y', `${y.toFixed(1)}px`);
}

export function Button({
  className,
  variant,
  size,
  type = 'button',
  onClick,
  onPointerEnter,
  onPointerMove,
  ...props
}: ButtonProps) {
  function handleClick(event: MouseEvent<HTMLButtonElement>): void {
    haptic('tap');
    onClick?.(event);
  }

  function handlePointerEnter(event: PointerEvent<HTMLButtonElement>): void {
    syncPointerOrigin(event);
    onPointerEnter?.(event);
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>): void {
    syncPointerOrigin(event);
    onPointerMove?.(event);
  }

  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      onClick={handleClick}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      {...props}
    />
  );
}
