/* oxlint-disable jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- backdrop click on a native modal dialog; keyboard users close it with Escape through onCancel. */
import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';

export interface DrawerProps {
  open: boolean;
  label: string;
  onClose: () => void;
  children: ReactNode;
  /** `nav`: narrow menu from the start edge. `panel`: wide card-coloured editor from the end edge. */
  variant?: 'nav' | 'panel';
}

/** Modal panel that slides in from an inline edge, so it mirrors in RTL. */
export function Drawer({
  open,
  label,
  onClose,
  children,
  variant = 'nav',
}: DrawerProps): ReactElement {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return undefined;
    }
    if (open && !dialog.open) {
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
    if (!open) {
      return undefined;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // A click landing on the dialog element itself is a click on the backdrop.
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
      className={
        variant === 'panel'
          ? 'repix-drawer repix-drawer-end m-0 ms-auto h-dvh max-h-none w-full max-w-xl bg-card p-0 text-card-foreground shadow-lg backdrop:bg-navy-950/60'
          : 'repix-drawer m-0 me-auto h-dvh max-h-none w-72 max-w-[85vw] bg-sidebar p-0 text-sidebar-foreground backdrop:bg-navy-950/60'
      }
    >
      {open ? children : null}
    </dialog>
  );
}
