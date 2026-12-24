/**
 * What the scheduling engine makes of a crop file. The tests check it, and print it as a calendar
 * that a gardener can read (calendar.txt).
 */
import { addDays, yearOf } from '../../../domain/dates';
import { type CropChoice, firstStage, resolveMethod } from '../../../domain/schedule';
import type { DateWindow, FrostDates } from '../../../domain/types';

export interface Grown {
  start: DateWindow;
  /** When young plants move to their bed. Absent for what grows where it was started. */
  plantOut?: DateWindow;
  /** When picking begins, from an early start to a late one. For a green manure, digging it in. */
  firstHarvest: DateWindow;
  /** The first harvest of an early start to the last harvest of a late one. */
  harvest: DateWindow;
}

/** A crop grown one way through one season. */
export function grow(choice: CropChoice, frost: FrostDates): Grown {
  const plan = resolveMethod(choice, frost, yearOf(frost.lastSafe));
  const stage = firstStage(choice.method);
  const start = plan[stage];
  const firstHarvest = plan.firstHarvest ?? plan.clear;
  if (!start || !firstHarvest) throw new Error(`${choice.crop.id} never crops`);
  return {
    start,
    plantOut: stage === 'plantOut' ? undefined : plan.plantOut,
    firstHarvest,
    harvest: { from: firstHarvest.from, to: (plan.lastHarvest ?? firstHarvest).to },
  };
}

/** When each care job falls, from an early start to a late one (the rule in docs/03 §4.5). */
export function careDates(
  { crop, method }: CropChoice,
  grown: Grown,
): { name: string; when: DateWindow }[] {
  return crop.care.flatMap(({ name, afterStage, offsetDays }) => {
    if (afterStage === 'sowDirect' && firstStage(method) !== 'sowDirect') return [];
    const anchor =
      afterStage === 'firstHarvest'
        ? grown.firstHarvest
        : afterStage === 'plantOut'
          ? (grown.plantOut ?? grown.start)
          : grown.start;
    const when = { from: addDays(anchor.from, offsetDays), to: addDays(anchor.to, offsetDays) };
    return [{ name, when }];
  });
}
