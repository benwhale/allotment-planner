import { saved, useToday } from '@/app/shell';
import { methodOf, stageWords } from '@/domain/schedule';
import type { ISODate, StageKey } from '@/domain/types';
import type { Grown } from '../model/grown';
import { cropLabel, onWords } from '../model/words';
import { markStage } from '../writes';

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
        : `${said} ${onWords(date, today)}`;
    return saved(title, markStage(grown, stage, date, title));
  };
}
