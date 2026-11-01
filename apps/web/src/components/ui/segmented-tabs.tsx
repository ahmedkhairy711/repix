import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import type { ShopIcon } from './icons';

export interface SegmentedTabOption<TValue extends string> {
  value: TValue;
  label: string;
  /** Optional leading icon from `components/ui/icons`. */
  icon?: typeof ShopIcon;
  /** Optional count shown after the label, such as members per role. */
  count?: number;
  /** Marks a tab whose content needs attention, such as a field with an error. */
  attention?: boolean;
}

export interface SegmentedTabsProps<TValue extends string> {
  label: string;
  value: TValue;
  options: readonly SegmentedTabOption<TValue>[];
  onChange: (value: TValue) => void;
  /** `fill` splits the width evenly; `scroll` keeps natural widths, hugs them, and scrolls when crowded. */
  layout?: 'fill' | 'scroll';
  /** Read after the label of tabs marked for attention. */
  attentionLabel?: string;
  className?: string;
}

interface IndicatorBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Segmented filter with arrow-key navigation that follows the reading direction. The highlight
 * glides to the chosen tab; it is measured from the tab itself, so it follows Arabic and English
 * layout, font loading, and resizing without special cases.
 */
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
  const [indicator, setIndicator] = useState<IndicatorBox | null>(null);
  // The first placement snaps; only later changes animate, so nothing slides in from a corner.
  const [animate, setAnimate] = useState(false);
  const selectedIndex = options.findIndex((option) => option.value === value);
  // Which reading edges hide more tabs, so a crowded `scroll` bar fades there instead of clipping.
  const [hidden, setHidden] = useState<HiddenEdges>({ start: false, end: false, rtl: false });

  function updateHiddenEdges(): void {
    if (listRef.current && layout === 'scroll') {
      const next = hiddenEdges(listRef.current);
      setHidden((current) => (sameEdges(current, next) ? current : next));
    }
  }

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) {
      return undefined;
    }

    function measure(): void {
      const selected = list?.querySelector<HTMLElement>(
        `[data-tab-index="${String(selectedIndex)}"]`,
      );
      if (!selected) {
        setIndicator(null);
        return;
      }
      setIndicator({
        x: selected.offsetLeft,
        y: selected.offsetTop,
        width: selected.offsetWidth,
        height: selected.offsetHeight,
      });
    }

    function measureEdges(): void {
      if (list && layout === 'scroll') {
        const next = hiddenEdges(list);
        setHidden((current) => (sameEdges(current, next) ? current : next));
      }
    }

    measure();
    measureEdges();
    const frame = requestAnimationFrame(() => setAnimate(true));
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            measure();
            measureEdges();
          });
    observer?.observe(list);
    for (const tab of list.querySelectorAll('[role="tab"]')) {
      observer?.observe(tab);
    }
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [selectedIndex, layout]);

  function select(index: number): void {
    const option = options[(index + options.length) % options.length];
    if (!option) {
      return;
    }
    haptic('selection');
    onChange(option.value);
    const tabs = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    const tab = tabs?.[(index + options.length) % options.length];
    tab?.focus();
    tab?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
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

  const indicatorStyle: CSSProperties | undefined = indicator
    ? {
        width: indicator.width,
        height: indicator.height,
        transform: `translate(${String(indicator.x)}px, ${String(indicator.y)}px)`,
      }
    : undefined;

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onScroll={updateHiddenEdges}
      style={fadeMask(hidden)}
      className={cn(
        'relative flex gap-1 rounded-sm bg-muted p-1',
        layout === 'scroll' ? 'w-fit max-w-full overflow-x-auto [scrollbar-width:none]' : 'w-full',
        className,
      )}
    >
      {indicator ? (
        <span
          aria-hidden="true"
          style={indicatorStyle}
          className={cn(
            'pointer-events-none absolute top-0 left-0 rounded-xs bg-card shadow-sm ring-1 ring-border/60 dark:bg-secondary dark:ring-0',
            animate &&
              'transition-[transform,width,height] duration-(--duration-slow) ease-(--ease-out-soft)',
          )}
        />
      ) : null}

      {options.map((option, index) => {
        const selected = option.value === value;
        const TabIcon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            data-tab-index={index}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => select(index)}
            onKeyDown={handleKeyDown}
            className={cn(
              'repix-press relative z-10 inline-flex min-h-9 items-center justify-center gap-2 rounded-xs px-3 font-medium whitespace-nowrap transition-colors duration-(--duration-base)',
              layout === 'fill' ? 'flex-1 text-xs' : 'shrink-0 px-3.5 text-sm',
              // Before the first measurement there is no highlight yet, so the tab paints its own.
              selected && !indicator && 'bg-card shadow-sm dark:bg-secondary',
              selected ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {TabIcon ? (
              <TabIcon
                aria-hidden="true"
                className={cn(
                  'size-4 shrink-0 transition-colors duration-(--duration-base)',
                  selected ? 'text-primary' : 'text-current',
                )}
              />
            ) : null}
            <span>{option.label}</span>
            {/* Real spaces keep the accessible name "Team 3", not "Team3"; flex layout ignores them. */}
            {option.count === undefined ? null : ' '}
            {option.count === undefined ? null : (
              <span
                className={cn(
                  'min-w-5 rounded-pill px-1.5 text-center text-xs leading-5 tabular-nums transition-colors duration-(--duration-base)',
                  selected
                    ? 'bg-primary/10 text-primary'
                    : 'bg-card/70 text-muted-foreground dark:bg-secondary/60',
                )}
              >
                {option.count}
              </span>
            )}
            {option.attention ? (
              <>
                <span aria-hidden="true" className="size-1.5 rounded-pill bg-error" />
                {attentionLabel ? ' ' : null}
                {attentionLabel ? <span className="sr-only">{attentionLabel}</span> : null}
              </>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

interface HiddenEdges {
  start: boolean;
  end: boolean;
  rtl: boolean;
}

/** Which reading edges of a scrolled list hide tabs. RTL scroll offsets run negative. */
function hiddenEdges(list: HTMLElement): HiddenEdges {
  const max = list.scrollWidth - list.clientWidth;
  const fromStart = Math.abs(list.scrollLeft);
  return {
    start: fromStart > 1,
    end: fromStart < max - 1,
    rtl: getComputedStyle(list).direction === 'rtl',
  };
}

function sameEdges(a: HiddenEdges, b: HiddenEdges): boolean {
  return a.start === b.start && a.end === b.end && a.rtl === b.rtl;
}

const FADE = '1.5rem';

/** Fades the reading edges that hide tabs, in either direction. */
function fadeMask(hidden: {
  start: boolean;
  end: boolean;
  rtl: boolean;
}): CSSProperties | undefined {
  if (!hidden.start && !hidden.end) {
    return undefined;
  }
  const start = hidden.start ? `transparent, black ${FADE}` : 'black';
  const end = hidden.end ? `black calc(100% - ${FADE}), transparent` : 'black';
  const mask = `linear-gradient(to ${hidden.rtl ? 'left' : 'right'}, ${start}, ${end})`;
  return { maskImage: mask, WebkitMaskImage: mask };
}
