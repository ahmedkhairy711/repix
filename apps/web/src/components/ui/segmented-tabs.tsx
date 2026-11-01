import { useRef, type KeyboardEvent } from 'react';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';

export interface SegmentedTabOption<TValue extends string> {
  value: TValue;
  label: string;
  /** Marks a tab whose content needs attention, such as a field with an error. */
  attention?: boolean;
}

export interface SegmentedTabsProps<TValue extends string> {
  label: string;
  value: TValue;
  options: readonly SegmentedTabOption<TValue>[];
  onChange: (value: TValue) => void;
  /** `fill` splits the width evenly; `scroll` keeps natural widths and scrolls when crowded. */
  layout?: 'fill' | 'scroll';
  /** Read after the label of tabs marked for attention. */
  attentionLabel?: string;
  className?: string;
}

/** Segmented filter with arrow-key navigation that follows the reading direction. */
export function SegmentedTabs<TValue extends string>({
  label,
  value,
  options,
  onChange,
  layout = 'fill',
  attentionLabel,
  className,
}: SegmentedTabsProps<TValue>) {
  const listRef = useRef<HTMLDivElement>(null);

  function select(index: number): void {
    const option = options[(index + options.length) % options.length];
    if (!option) {
      return;
    }
    haptic('selection');
    onChange(option.value);
    const tabs = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[(index + options.length) % options.length]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    const current = options.findIndex((option) => option.value === value);
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const backward = rtl ? 'ArrowRight' : 'ArrowLeft';
    const moves: Record<string, number> = {
      [forward]: current + 1,
      [backward]: current - 1,
      Home: 0,
      End: options.length - 1,
    };
    const next = moves[event.key];
    if (next !== undefined) {
      event.preventDefault();
      select(next);
    }
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      className={cn(
        'flex gap-1 rounded-sm bg-muted p-1',
        layout === 'scroll' && 'overflow-x-auto',
        className,
      )}
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => select(index)}
            onKeyDown={handleKeyDown}
            className={cn(
              'repix-press min-h-9 rounded-xs px-3 text-xs font-medium transition-colors duration-(--duration-base)',
              layout === 'fill' ? 'flex-1' : 'shrink-0',
              selected
                ? 'bg-card text-foreground shadow-sm dark:bg-secondary'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <span className="inline-flex items-center gap-1.5">
              {option.label}
              {option.attention ? (
                <>
                  <span aria-hidden="true" className="size-1.5 rounded-pill bg-error" />
                  {attentionLabel ? <span className="sr-only">{attentionLabel}</span> : null}
                </>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
