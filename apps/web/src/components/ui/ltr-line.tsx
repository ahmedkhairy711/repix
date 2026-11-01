import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * One line of left-to-right text (email, phone, link) inside any layout. The line keeps the page's
 * start edge, while the text keeps its own direction and is cut at its own end when too long.
 */
export function LtrLine({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('flex min-w-0', className)}>
      <span dir="ltr" className="truncate">
        {children}
      </span>
    </span>
  );
}
