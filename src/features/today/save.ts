import { reportUndo } from '@/app/shell';
import { repo } from '@/db';
import { closeToast, showToast, type ToastOptions } from '@/ui/Toast';

/** Each message takes the place of the one before, or they would cover the list being ticked off. */
const TOAST_ID = 'today';
let latest = 0;

interface Extras {
  /** What was written down, for something that the app chose. It is asked once that is saved. */
  detail?: () => string;
  /** Stands beside "Undo". */
  otherAction?: ToastOptions['otherAction'];
  /** Runs when the user has undone it from the message. */
  onUndone?: () => void;
}

/**
 * Saves something, says so, and offers to undo it. Returns the way back. When a save fails the shell
 * says so, and nobody here has to.
 */
export async function save(
  said: string,
  write: (label: string) => Promise<number | null>,
  { detail, otherAction, onUndone }: Extras = {},
): Promise<() => Promise<void>> {
  const historyId = await write(said);
  const nth = ++latest;
  const takeBack = async () => {
    if (nth === latest) closeToast(TOAST_ID);
    if (historyId !== null) reportUndo(await repo.undo({ historyId }));
  };
  showToast({
    id: TOAST_ID,
    title: said,
    ...(detail && { detail: detail() }),
    ...(historyId !== null && {
      action: { label: 'Undo', run: () => void takeBack().then(onUndone) },
    }),
    ...(otherAction && { otherAction }),
  });
  return takeBack;
}
