import type { ReactElement, ReactNode } from 'react';
import { Button } from './button';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  type DialogFromDirection,
} from './dialog';
import { Spinner } from './spinner';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  closeLabel?: string;
  confirmVariant?: 'destructive' | 'primary';
  from?: DialogFromDirection;
  icon?: ReactNode;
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
  closeLabel,
  confirmVariant = 'destructive',
  from = 'top',
  icon,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps): ReactElement {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onCancel();
        }
      }}
      from={from}
      busy={busy}
      closeLabel={closeLabel ?? 'Close'}
      hapticCue="warning"
      className="sm:max-w-md"
    >
      <DialogHeader>
        {icon ? (
          <div className="mb-1 flex size-10 items-center justify-center rounded-md bg-destructive/10 text-destructive">
            {icon}
          </div>
        ) : null}
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={confirmVariant}
          size="sm"
          disabled={busy}
          onClick={onConfirm}
        >
          {busy ? <Spinner /> : null}
          <span>{confirmLabel}</span>
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
