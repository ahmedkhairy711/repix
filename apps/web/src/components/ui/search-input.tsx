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
 * The one search box: a magnifier as a real flex sibling at the reading start so the icon
 * can never overlap LTR/RTL placeholder or typed text, even when `dir="auto"` flips direction.
 */
export function SearchInput({
  wrapperClassName,
  className,
  ...props
}: SearchInputProps): ReactElement {
  return (
    <div
      className={cn(
        'flex h-11 w-full items-center gap-2 rounded-sm border border-input bg-card px-3 transition-[border-color,box-shadow] duration-(--duration-base) hover:border-muted-foreground/50 focus-within:border-primary has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50',
        wrapperClassName,
        className,
      )}
    >
      <MagnifierIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <Input
        type="search"
        dir="auto"
        className="h-full min-w-0 flex-1 border-0 bg-transparent px-0 py-0 shadow-none hover:border-transparent focus:border-transparent focus:outline-none disabled:opacity-100"
        {...props}
      />
    </div>
  );
}
