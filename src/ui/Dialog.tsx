import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Dialog as Base } from '@base-ui/react/dialog';
import { type ReactNode, useRef } from 'react';
import { Button } from './Button';

// Backdrops are drawn even when a sheet is open underneath, which counts as a dialog itself.
// Above toasts, which would otherwise cover the buttons at the bottom of a phone.
const backdrop =
  'fixed inset-0 z-70 bg-scrim transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0';
const popup =
  'fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-70 mx-auto flex max-h-[85dvh] max-w-md flex-col gap-3 overflow-y-auto rounded-card border-(length:--stroke) border-control-line bg-surface p-5 text-ink outline-none transition-[opacity,translate] duration-200 ease-ui data-ending-style:translate-y-4 data-ending-style:opacity-0 data-starting-style:translate-y-4 data-starting-style:opacity-0 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2';

/** A short task on top of the page. Sits low, within reach of a thumb. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  actions,
  closeLabel = 'Close',
  isUnasked = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  /** For a question that does not have to be answered: 'Skip'. */
  closeLabel?: string;
  /** It came up by itself, so a tap that was meant for the page below does not close it. */
  isUnasked?: boolean;
}) {
  // The first control can be far down, or the only one until the rest has loaded, and whatever has
  // the focus is scrolled into view. So the dialog itself has it: it opens at its title, and no
  // keyboard comes up over it.
  const top = useRef<HTMLDivElement>(null);
  return (
    <Base.Root
      open={open}
      onOpenChange={(next) => !next && onClose()}
      disablePointerDismissal={isUnasked}
    >
      <Base.Portal>
        <Base.Backdrop forceRender className={backdrop} />
        <Base.Popup ref={top} initialFocus={top} className={popup}>
          <Base.Title className="text-heading">{title}</Base.Title>
          <div>{children}</div>
          <div className="mt-2 flex flex-col gap-3">
            {actions}
            <Button variant="secondary" onClick={onClose}>
              {closeLabel}
            </Button>
          </div>
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  );
}

/**
 * Asks before something that cannot be undone. Anything that can be undone should happen at once
 * with an undo toast instead.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  children,
  confirmLabel,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  busy?: boolean;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop forceRender className={backdrop} />
        <AlertDialog.Popup className={popup}>
          <AlertDialog.Title className="text-heading">{title}</AlertDialog.Title>
          <AlertDialog.Description render={<div />}>{children}</AlertDialog.Description>
          <div className="mt-2 flex flex-col gap-3">
            <Button variant="destructive" onClick={onConfirm} disabled={busy}>
              {confirmLabel}
            </Button>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
