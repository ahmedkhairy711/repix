import type { ReactElement } from 'react';
import { cn } from '@/lib/utils';
import { MagnifierIcon } from './icons';
import { Input, type InputProps } from './input';

export interface SearchInputProps extends Omit<InputProps, 'type' | 'aria-label'> {
  /** Search boxes have no visible label, so the accessible name is required. */
  'aria-label': string;
  /** Classes for the wrapper, which sets the width. */
  wrapperClassName?: string;
}

/**
 * The one search box: a magnifier at the reading start, room for it in the text, and a
 * placeholder that follows the page direction until the person types.
 */
export function SearchInput({
  wrapperClassName,
  className,
  ...props
}: SearchInputProps): ReactElement {
  return (
    <div className={cn('relative', wrapperClassName)}>
      <MagnifierIcon
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground"
      />
      <Input type="search" dir="auto" className={cn('ps-9', className)} {...props} />
    </div>
  );
}
