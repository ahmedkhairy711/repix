import { useEffect, useRef, type ReactElement } from 'react';
import { haptic } from '@/lib/haptics';
import { Button } from './button';
import { Spinner } from './spinner';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps): ReactElement {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      haptic('warning');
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
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) {
          onCancel();
        }
      }}
      className="repix-dialog-in m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-border bg-card p-6 text-start text-card-foreground shadow-xl backdrop:bg-navy-950/55 backdrop:backdrop-blur-xs"
    >
      {open ? (
        <>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} autoFocus onClick={onCancel}>
              {cancelLabel}
            </Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={onConfirm}>
              {busy ? <Spinner /> : null}
              <span>{confirmLabel}</span>
            </Button>
          </div>
        </>
      ) : null}
    </dialog>
  );
}
