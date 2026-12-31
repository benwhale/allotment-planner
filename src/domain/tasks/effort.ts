/**
 * About how many minutes a job takes. Nobody publishes such a table for a plot of this size, so these
 * are round figures of our own (docs/02 §4.1), for one person without machines and with the tools at
 * hand. They only have to be good enough to tell a job of five minutes from one of an hour.
 */
import { areaM2 } from '../geometry';
import { isLifted } from '../schedule';
import type { Amendment, Bed, Plot, Task } from '../types';
import type { Job } from './agenda';
import type { CropLibrary, PlotRecords } from './gather';

export type EffortRecords = Pick<PlotRecords, 'beds' | 'plantings'> & { library: CropLibrary };

/** Minutes to begin with, and then for each square metre. */
type Rate = readonly [start: number, perM2: number];

const SOIL: Partial<Record<Amendment['kind'], Rate>> = {
  manure: [10, 6],
  compost: [10, 6],
  leafmould: [10, 6],
  mulch: [10, 6],
  covered: [10, 2],
  'green-manure-dug-in': [5, 5],
  'ph-test': [10, 0],
};
const OTHER_SOIL: Rate = [5, 2];
const SOW: Rate = [5, 4];
const PLANT: Rate = [5, 5];
const CLEAR: Rate = [5, 5];
const LIFT: Rate = [5, 4];
const PICK: Rate = [3, 2];
const COVER: Rate = [5, 2];
const PUT_UP: Rate = [5, 5];
const THIN: Rate = [3, 4];
const CARE: Rate = [3, 2];

/** Leeks and parsnips are taken as they are wanted, however many there are. */
const TAKE_SOME = 5;
const PRUNE_TREE = 30;
const TREE = 15;
/** Nobody but the user knows what a job of their own takes. */
const OWN = 15;
const LOOK = 2;
/** For a job without a bed. */
const USUAL_M2 = 2;

/** One can filled, carried and poured. */
const CAN_MINUTES = 1.5;

function rateOf(task: Task, records: EffortRecords): Rate {
  const { kind, key, treeId, title, action, plantingId } = task;
  if (kind === 'custom') return [OWN, 0];
  if (kind === 'observe') return [LOOK, 0];
  if (treeId) return [/\bprun/i.test(title) ? PRUNE_TREE : TREE, 0];
  switch (kind) {
    case 'condition':
      return (action && 'amendment' in action && SOIL[action.amendment]) || OTHER_SOIL;
    case 'sow-direct':
      return SOW;
    case 'plant-out':
      return PLANT;
    case 'clear':
      return CLEAR;
    case 'protect':
      return COVER;
    case 'harvest': {
      const planting = records.plantings.find(({ id }) => id === plantingId);
      const crop = planting && records.library.crop(planting.cropId);
      if (crop?.harvest.style === 'stand') return [TAKE_SOME, 0];
      return crop && isLifted(crop) ? LIFT : PICK;
    }
    default:
      if (key.includes(':support:')) return PUT_UP;
      return /:care:thin-/.test(key) ? THIN : CARE;
  }
}

function sizeOf({ plantingId, bedId }: Task, { beds, plantings }: EffortRecords): number {
  const planting = plantings.find(({ id }) => id === plantingId);
  const bed = beds.find(({ id }) => id === (bedId ?? planting?.bedId));
  const ground = planting?.region ?? bed?.shape;
  return ground ? areaM2(ground) : USUAL_M2;
}

/** To five minutes, because more than that nobody can know. A look at something is less. */
const rough = (minutes: number): number =>
  minutes <= LOOK ? LOOK : Math.max(5, Math.round(minutes / 5) * 5);

/** The same in several beds is done in each of them. */
export function jobMinutes({ tasks }: Pick<Job, 'tasks'>, records: EffortRecords): number {
  const all = tasks.map((task) => {
    const [start, perM2] = rateOf(task, records);
    return start + perM2 * sizeOf(task, records);
  });
  return rough(all.reduce((sum, minutes) => sum + minutes, 0));
}

/** For so many cans, or minutes with the hose. A drip line does it while something else is done. */
export function wateringMinutes(
  units: number,
  { wateringMethod }: Pick<Plot['defaults'], 'wateringMethod'>,
): number {
  if (units <= 0) return 0;
  if (wateringMethod === 'drip') return LOOK;
  return wateringMethod === 'can' ? units * CAN_MINUTES : units;
}

/** How many cans, or minutes with the hose, there is time for. */
export function unitsInTime(
  minutes: number,
  { wateringMethod }: Pick<Plot['defaults'], 'wateringMethod'>,
): number {
  if (wateringMethod === 'drip') return minutes >= LOOK ? Number.POSITIVE_INFINITY : 0;
  return Math.max(0, Math.floor(minutes / (wateringMethod === 'can' ? CAN_MINUTES : 1)));
}
