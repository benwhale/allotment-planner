import { toastUndo, useToday } from '@/app/shell';
import { methodOf, stageWords } from '@/domain/schedule';
import type { ISODate, StageKey } from '@/domain/types';
import { showToast } from '@/ui/Toast';
import type { Grown } from '../model/grown';
import { cropLabel, dayWords } from '../model/words';
import { markStage } from '../writes';

/** Runs a save and offers to undo it, or says that it did not work. */
export async function saved(title: string, save: Promise<number | null>): Promise<boolean> {
  try {
    toastUndo(title, await save);
    return true;
  } catch {
    showToast({ title: 'That could not be saved', detail: 'Nothing was changed. Try again.' });
    return false;
  }
}

/** Says that a step was done, on a day or not after all. */
export function useStep(grown: Grown) {
  const today = useToday();
  return (stage: StageKey, date: ISODate | null): Promise<boolean> => {
    const { crop, row } = grown;
    const done = stageWords(stage, crop, methodOf(crop, row.methodId)).done.toLowerCase();
    const said = `${cropLabel(crop)} ${done}`;
    const title = !date
      ? `No longer noted: ${done}`
      : date === today
        ? `${said} today`
        : `${said} on ${dayWords(date, today)}`;
    return saved(title, markStage(grown, stage, date, title));
  };
}
