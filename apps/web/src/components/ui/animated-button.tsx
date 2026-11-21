import {
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { CheckIcon } from './icons';

export interface AnimatedButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual style inspired by Vengeance UI (`my-animated-button`). */
  variant?: 'beam' | 'glass' | 'success';
  size?: 'sm' | 'md';
  icon?: ReactNode;
  /** Optional text to copy automatically on click with animated checkmark morph. */
  copyValue?: string;
  /** Label shown temporarily after `copyValue` is copied. */
  copiedLabel?: string;
  /** Callback invoked when `copyValue` is copied. */
  onCopyValue?: (val: string) => Promise<void> | void;
}

/**
 * Interactive shimmer & border-beam button inspired by Vengeance UI (`my-animated-button`).
 * Includes built-in animated copy-to-clipboard confirmation state.
 */
export function AnimatedButton({
  variant = 'beam',
  size = 'md',
  icon,
  copyValue,
  copiedLabel,
  onCopyValue,
  className,
  children,
  onClick,
  ...props
}: AnimatedButtonProps): ReactElement {
  const [copied, setCopied] = useState(false);

  const handleClick = (event: MouseEvent<HTMLButtonElement>): void => {
    haptic('tap');
    if (copyValue !== undefined) {
      setCopied(true);
      window.setTimeout(() => {
        setCopied(false);
      }, 2000);
      if (onCopyValue) {
        void onCopyValue(copyValue);
      } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
        void navigator.clipboard.writeText(copyValue);
      }
    }
    onClick?.(event);
  };

  const activeVariant = copied ? 'success' : variant;

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        'repix-press group relative inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-(--duration-base) ease-(--ease-out-soft) disabled:pointer-events-none disabled:opacity-50',
        size === 'sm' ? 'h-9 px-3.5 text-xs' : 'h-10 px-4 text-xs sm:text-sm',
        activeVariant === 'beam' &&
          'repix-animated-btn-beam hover:-translate-y-0.5 hover:brightness-105',
        activeVariant === 'glass' &&
          'repix-animated-btn-glass overflow-hidden border border-primary/35 bg-card text-foreground shadow-2xs hover:-translate-y-0.5 hover:border-primary/65 hover:bg-primary/10',
        activeVariant === 'success' && 'border border-success/40 bg-success text-white shadow-sm',
        className,
      )}
      {...props}
    >
      {copied ? (
        <CheckIcon aria-hidden="true" className="repix-icon-success size-4 shrink-0" />
      ) : icon ? (
        <span className="repix-icon-pop inline-flex shrink-0 items-center">{icon}</span>
      ) : null}
      <span className=" relative z-10">{copied && copiedLabel ? copiedLabel : children}</span>
    </button>
  );
}
