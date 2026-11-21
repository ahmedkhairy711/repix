import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { AltArrowDownIcon } from './icons';

interface AccordionContextValue {
  openValues: Set<string>;
  toggleValue: (val: string) => void;
}

const AccordionContext = createContext<AccordionContextValue | null>(null);

export interface AnimatedAccordionProps {
  children: ReactNode;
  /** Initial expanded item value(s). */
  defaultValue?: string | string[];
  /** Allow multiple items to stay open simultaneously. Defaults to `true`. */
  multiple?: boolean;
  className?: string;
}

/**
 * Spring-animated Accordion primitive inspired by Animate UI (`base-ui/accordion`).
 * Uses CSS Grid (`0fr` -> `1fr`) so panel content stays mounted for instant keyboard/test access
 * while animating height and opacity smoothly at 60fps.
 */
export function AnimatedAccordion({
  children,
  defaultValue,
  multiple = true,
  className,
}: AnimatedAccordionProps): ReactElement {
  const [openValues, setOpenValues] = useState<Set<string>>(() => {
    if (!defaultValue) {
      return new Set();
    }
    return new Set(Array.isArray(defaultValue) ? defaultValue : [defaultValue]);
  });

  const toggleValue = useCallback(
    (val: string): void => {
      haptic('tap');
      setOpenValues((prev) => {
        const next = new Set(multiple ? prev : []);
        if (prev.has(val)) {
          next.delete(val);
        } else {
          next.add(val);
        }
        return next;
      });
    },
    [multiple],
  );

  const contextValue = useMemo(() => ({ openValues, toggleValue }), [openValues, toggleValue]);

  return (
    <AccordionContext.Provider value={contextValue}>
      <div className={cn('space-y-3', className)}>{children}</div>
    </AccordionContext.Provider>
  );
}

export interface AnimatedAccordionItemProps {
  value: string;
  title: string;
  subtitle?: string;
  stepNumber?: number | string;
  badge?: string;
  badgeTone?: 'primary' | 'success' | 'neutral';
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function AnimatedAccordionItem({
  value,
  title,
  subtitle,
  stepNumber,
  badge,
  badgeTone = 'primary',
  icon,
  children,
  className,
}: AnimatedAccordionItemProps): ReactElement {
  const ctx = useContext(AccordionContext);
  const baseId = useId();
  const triggerId = `${baseId}-trigger`;
  const panelId = `${baseId}-panel`;
  const isOpen = ctx ? ctx.openValues.has(value) : true;

  const badgeClasses =
    badgeTone === 'success'
      ? 'border-success/30 bg-success/10 text-success'
      : badgeTone === 'neutral'
        ? 'border-border bg-muted text-muted-foreground'
        : 'border-primary/30 bg-primary/10 text-primary';

  return (
    <div
      data-state={isOpen ? 'open' : 'closed'}
      className={cn(
        'overflow-hidden rounded-xl border transition-all duration-(--duration-base)',
        isOpen
          ? 'border-primary/40 bg-card shadow-sm'
          : 'border-border/80 bg-card/70 hover:border-primary/25 hover:bg-card',
        className,
      )}
    >
      <button
        id={triggerId}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => ctx?.toggleValue(value)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start transition-colors focus-visible:outline-none"
      >
        <div className="flex min-w-0 items-center gap-3">
          {stepNumber !== undefined ? (
            <span
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-lg border text-xs font-bold transition-colors',
                isOpen
                  ? 'border-primary bg-primary text-primary-foreground shadow-2xs'
                  : 'border-border bg-muted/70 text-muted-foreground',
              )}
            >
              {String(stepNumber)}
            </span>
          ) : icon ? (
            <span
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors',
                isOpen
                  ? 'border-primary/30 bg-primary/15 text-primary'
                  : 'border-border bg-muted/60 text-muted-foreground',
              )}
            >
              {icon}
            </span>
          ) : null}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-foreground">{title}</span>
              {badge ? (
                <span
                  className={cn(
                    'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
                    badgeClasses,
                  )}
                >
                  {badge}
                </span>
              ) : null}
            </div>
            {subtitle ? (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>
        </div>

        <span
          aria-hidden="true"
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-full border border-border/70 bg-background/80 text-muted-foreground transition-transform duration-300 ease-(--ease-spring)',
            isOpen && 'rotate-180 border-primary/30 bg-primary/10 text-primary',
          )}
        >
          <AltArrowDownIcon className="size-4" />
        </span>
      </button>

      <section
        id={panelId}
        aria-labelledby={triggerId}
        data-state={isOpen ? 'open' : 'closed'}
        className="repix-accordion-collapse"
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-border/60 bg-background/40 px-4 py-4">{children}</div>
        </div>
      </section>
    </div>
  );
}
