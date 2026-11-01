/* oxlint-disable jsx-a11y/prefer-tag-over-role, jsx-a11y/click-events-have-key-events -- ARIA listbox pattern: native select cannot be styled, and keyboard handling lives on the list container. */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { AltArrowDownIcon, CheckIcon } from './icons';

export interface ListboxOption<TValue extends string> {
  value: TValue;
  label: string;
  description?: string;
}

export interface ListboxProps<TValue extends string> {
  id?: string;
  /** An empty value shows the placeholder until the user chooses. */
  value: TValue | '';
  placeholder?: string;
  options: readonly ListboxOption<TValue>[];
  onChange: (value: TValue) => void;
  disabled?: boolean;
  title?: string;
  size?: 'sm' | 'md';
  /** Which trigger edge the menu lines up with; `end` keeps a wide menu inside a narrow trailing slot. */
  align?: 'start' | 'end';
  className?: string;
  'aria-label'?: string;
}

const TYPEAHEAD_RESET_MS = 500;

function nextTypeaheadQuery(state: { query: string; at: number }, key: string): string {
  const now = Date.now();
  state.query = now - state.at > TYPEAHEAD_RESET_MS ? key : state.query + key;
  state.at = now;
  return state.query;
}

export function Listbox<TValue extends string>({
  id,
  value,
  placeholder,
  options,
  onChange,
  disabled = false,
  title,
  align = 'start',
  size = 'md',
  className,
  'aria-label': ariaLabel,
}: ListboxProps<TValue>): ReactElement {
  const generatedId = useId();
  const listId = `${generatedId}-list`;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const typeaheadRef = useRef({ query: '', at: 0 });

  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    listRef.current?.focus();

    function handlePointerDown(event: MouseEvent): void {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      listRef.current
        ?.querySelector(`[data-index="${String(activeIndex)}"]`)
        ?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [open, activeIndex]);

  function openList(): void {
    setActiveIndex(
      Math.max(
        0,
        options.findIndex((option) => option.value === value),
      ),
    );
    setOpen(true);
  }

  function closeList(): void {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function selectOption(option: ListboxOption<TValue> | undefined): void {
    closeList();
    if (option && option.value !== value) {
      haptic('selection');
      onChange(option.value);
    }
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openList();
    }
  }

  function moveTypeahead(key: string): void {
    const query = nextTypeaheadQuery(typeaheadRef.current, key).toLowerCase();
    const match = options.findIndex((option) => option.label.toLowerCase().startsWith(query));
    if (match >= 0) {
      setActiveIndex(match);
    }
  }

  function handleListKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActiveIndex((index) => Math.min(index + 1, options.length - 1));
        return;
      case 'ArrowUp':
        event.preventDefault();
        setActiveIndex((index) => Math.max(index - 1, 0));
        return;
      case 'Home':
        event.preventDefault();
        setActiveIndex(0);
        return;
      case 'End':
        event.preventDefault();
        setActiveIndex(options.length - 1);
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        selectOption(options[activeIndex]);
        return;
      case 'Escape':
        event.preventDefault();
        closeList();
        return;
      case 'Tab':
        setOpen(false);
        return;
      default:
        if (event.key.length === 1) {
          moveTypeahead(event.key);
        }
    }
  }

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        title={title}
        disabled={disabled}
        onClick={() => {
          if (open) {
            closeList();
          } else {
            openList();
          }
        }}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          'repix-press flex w-full items-center justify-between gap-2 rounded-sm border border-input bg-card text-start text-foreground transition-[border-color] duration-(--duration-base) hover:border-muted-foreground/50 disabled:cursor-not-allowed disabled:opacity-50',
          size === 'sm' ? 'h-9 px-3 text-xs font-medium' : 'h-11 px-3.5 text-sm',
          open && 'border-primary',
        )}
      >
        <span className={cn('truncate', !selected && 'text-muted-foreground')}>
          {selected?.label ?? placeholder}
        </span>
        <AltArrowDownIcon
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform duration-(--duration-base)',
            open && 'rotate-180',
          )}
        />
      </button>

      {open ? (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label={ariaLabel}
          aria-activedescendant={`${listId}-${String(activeIndex)}`}
          onKeyDown={handleListKeyDown}
          className={cn(
            'repix-pop absolute z-30',
            align === 'end' ? 'end-0' : 'start-0',
            ' mt-1.5 max-h-64 w-full min-w-44 overflow-y-auto rounded-md border border-border bg-popover p-1.5 text-popover-foreground shadow-md outline-none',
          )}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            return (
              <div
                key={option.value}
                id={`${listId}-${String(index)}`}
                role="option"
                tabIndex={-1}
                aria-selected={isSelected}
                data-index={index}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectOption(option)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 rounded-xs px-2.5 py-2 text-start text-sm',
                  index === activeIndex && 'bg-muted',
                )}
              >
                <span className="min-w-0">
                  <span className={cn('block truncate', isSelected && 'font-medium')}>
                    {option.label}
                  </span>
                  {option.description ? (
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {option.description}
                    </span>
                  ) : null}
                </span>
                {isSelected ? (
                  <CheckIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
