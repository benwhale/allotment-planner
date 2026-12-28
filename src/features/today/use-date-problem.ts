import { dateProblem } from '@/domain/forecast';
import { withHarvests } from '@/domain/schedule';
import type { ISODate, StageKey, Task } from '@/domain/types';
import { useDay } from './day';

/** What is wrong with a day for a job that was done, or for a crop that failed. */
export function useDateProblem() {
  const { today, records } = useDay();
  return ({ plantingId, action }: Task, date: ISODate, as?: StageKey): string | undefined => {
    const stage = as ?? (action && 'stage' in action ? action.stage : undefined);
    const row = records.plantings.find(({ id }) => id === plantingId);
    const crop = row && records.library.crop(row.cropId);
    if (!stage || !crop) return undefined;
    return dateProblem(
      { planting: withHarvests(row, records.harvests), crop, row },
      stage,
      date,
      today,
    );
  };
}
