import type { ReactElement, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface GradientTextProps {
  children: ReactNode;
  className?: string;
}

/** Flowing purple-indigo-sky gradient headline text inspired by Animate UI `GradientText`. */
export function GradientText({ children, className }: GradientTextProps): ReactElement {
  return (
    <span
      className={cn(
        'repix-gradient-text bg-gradient-to-r from-purple-300 via-white to-sky-300 bg-clip-text text-transparent',
        className,
      )}
    >
      {children}
    </span>
  );
}

export interface HighlightTextProps {
  children: ReactNode;
  className?: string;
}

/** RTL-safe marker-pen highlight sweep inspired by Animate UI `HighlightText`. */
export function HighlightText({ children, className }: HighlightTextProps): ReactElement {
  return (
    <span
      className={cn(
        'repix-highlight-sweep inline-block rounded-xs bg-gradient-to-r from-primary/18 via-purple-400/22 to-primary/14 px-1.5 py-0.5 text-foreground dark:from-purple-500/35 dark:via-indigo-500/35 dark:to-purple-500/30',
        className,
      )}
    >
      {children}
    </span>
  );
}
