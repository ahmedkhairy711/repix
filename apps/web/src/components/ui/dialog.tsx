import { useEffect, useRef, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';

export type DialogFromDirection = 'top' | 'bottom' | 'left' | 'right';

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  from?: DialogFromDirection;
  showCloseButton?: boolean;
  closeLabel?: string;
  busy?: boolean;
  hapticCue?: 'warning' | 'tap' | 'none';
  className?: string;
  children: ReactNode;
}

export function Dialog({
  open,
  onOpenChange,
  from = 'top',
  showCloseButton = true,
  closeLabel = 'Close',
  busy = false,
  hapticCue = 'tap',
  className,
  children,
}: DialogProps): ReactElement {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      if (hapticCue !== 'none') {
        haptic(hapticCue);
      }
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open, hapticCue]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) {
      return undefined;
    }
    function handleBackdropClick(event: MouseEvent): void {
      if (event.target === dialog && !busy) {
        onOpenChange(false);
      }
    }
    dialog.addEventListener('click', handleBackdropClick);
    return () => {
      dialog.removeEventListener('click', handleBackdropClick);
    };
  }, [open, busy, onOpenChange]);

  function handleDismiss(): void {
    if (!busy) {
      onOpenChange(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      data-slot="dialog-content"
      data-from={from}
      onCancel={(event) => {
        event.preventDefault();
        handleDismiss();
      }}
      className={cn(
        'repix-dialog-in m-auto w-[calc(100%-2rem)] max-w-sm overflow-visible rounded-lg bg-popover p-0 text-start text-sm text-popover-foreground shadow-2xl ring-1 ring-foreground/10 outline-none',
        'backdrop:bg-navy-950/35 backdrop:backdrop-blur-xs',
        className,
      )}
    >
      {open ? (
        <div className="relative grid gap-4 p-5">
          {children}
          {showCloseButton ? (
            <button
              type="button"
              data-slot="dialog-close"
              disabled={busy}
              aria-label={closeLabel}
              onClick={handleDismiss}
              className="absolute end-3 top-3 inline-flex size-8 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-4"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}

export function DialogHeader({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="dialog-header"
      className={cn('flex flex-col gap-1.5 pe-7', className)}
      {...props}
    />
  );
}

export function DialogTitle({ className, children, ...props }: ComponentProps<'h2'>): ReactElement {
  return (
    <h2
      data-slot="dialog-title"
      className={cn(
        'text-base leading-snug font-semibold tracking-tight text-foreground',
        className,
      )}
      {...props}
    >
      {children}
    </h2>
  );
}

export function DialogDescription({ className, ...props }: ComponentProps<'p'>): ReactElement {
  return (
    <p
      data-slot="dialog-description"
      className={cn('text-sm leading-relaxed text-muted-foreground', className)}
      {...props}
    />
  );
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        '-mx-5 -mb-5 mt-1 flex flex-col-reverse gap-2 rounded-b-lg border-t border-border/70 bg-muted/50 px-5 py-3.5 sm:flex-row sm:justify-end',
        className,
      )}
      {...props}
    />
  );
}
