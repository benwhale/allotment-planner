import { reportUndo } from '@/app/shell';
import { repo } from '@/db';
import { closeToast, showToast, type ToastOptions } from '@/ui/Toast';

/** Each message takes the place of the one before, or they would cover the list being ticked off. */
const TOAST_ID = 'seeds';

/** Takes back one step, and says so when that is not possible any more. */
export const takeBack = async (historyId: number | null): Promise<void> => {
  if (historyId !== null) reportUndo(await repo.undo({ historyId }));
};

/** The last thing that was said is no longer true. */
export const unsay = () => closeToast(TOAST_ID);

/** Says what was saved, and offers to undo it. When a save fails, the shell says so. */
export function say(
  title: string,
  historyId: number | null,
  {
    onUndone,
    ...more
  }: Pick<ToastOptions, 'detail' | 'otherAction'> & { onUndone?: () => void } = {},
): void {
  const undo = () => {
    onUndone?.();
    void takeBack(historyId);
  };
  showToast({
    id: TOAST_ID,
    title,
    ...more,
    ...(historyId !== null && { action: { label: 'Undo', run: undo } }),
  });
}
