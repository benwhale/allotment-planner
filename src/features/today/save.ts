import { reportUndo } from '@/app/shell';
import { repo } from '@/db';
import { closeToast, showToast, type ToastOptions } from '@/ui/Toast';

/** Each message takes the place of the one before, or they would cover the list being ticked off. */
const TOAST_ID = 'today';
let latest = 0;

interface Extras {
  /** What was written down, or where. It is asked once that is saved, and can be empty. */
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
  extras?: Extras,
): Promise<() => Promise<void>> {
  const historyId = await write(said);
  return say(said, historyId === null ? [] : [historyId], extras);
}

/** Says what has been saved, in one step or in several. Undo takes back all of them. */
export function say(
  said: string,
  steps: readonly number[],
  { detail, otherAction, onUndone }: Extras = {},
): () => Promise<void> {
  const nth = ++latest;
  const takeBack = async () => {
    if (nth === latest) closeToast(TOAST_ID);
    for (const historyId of [...steps].reverse()) {
      const undone = await repo.undo({ historyId });
      if (!undone.ok) return reportUndo(undone);
    }
  };
  const words = detail?.();
  showToast({
    id: TOAST_ID,
    title: said,
    ...(words && { detail: words }),
    ...(steps.length > 0 && {
      action: { label: 'Undo', run: () => void takeBack().then(onUndone) },
    }),
    ...(otherAction && { otherAction }),
  });
  return takeBack;
}
