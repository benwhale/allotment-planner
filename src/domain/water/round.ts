/**
 * A round of watering when there is not the water, or the time, for everything: which beds to do,
 * in which order, and how far so many cans go.
 */
import type { Plot } from '../types';
import { choiceOf, litresIn, unitsFor, type WateringChoice } from './amounts';
import type { BedWater, PlantingWater } from './bed-water';
import { TURNS } from './priority';

type Defaults = Plot['defaults'];

/** What one bed gets. */
export interface Stop<Bed extends BedWater = BedWater> {
  bed: Bed;
  /** The plants that it is for, those that need it most first. */
  plantings: PlantingWater[];
  /** A good soak for them, or as much of one as is left. */
  litres: number;
  /** The same in whole cans, or in minutes with the hose. */
  units: number;
  /** What a good soak for them would take, where there is less than that left. */
  soakUnits: number | null;
  /** What to write down when it is done. */
  choice: WateringChoice;
}

export interface RoundPlan<Bed extends BedWater = BedWater> {
  /** In the order to do them. */
  stops: Stop<Bed>[];
  /** What the stops come to, in cans or minutes and in litres. */
  units: number;
  litres: number;
  /** Beds where something still goes without, in the order in which it would be their turn. */
  next: Bed[];
  /** The cans or minutes that it takes to do what cannot wait, whether or not there are that many. */
  urgentUnits: number;
}

/** Whether everything that could not wait for water has had a soak today. */
export function isUrgentServed(beds: readonly BedWater[]): boolean {
  const served = beds.flatMap(({ plantings }) => plantings.map((planting) => planting.served));
  return served.includes('all') && !served.includes('part');
}

/** What plants of one bed ask for that have the same turn. Water poured there is shared among them. */
interface Need<Bed extends BedWater> {
  bed: Bed;
  turn: number;
  plantings: PlantingWater[];
  litres: number;
  areaM2: number;
}

function needsOf<Bed extends BedWater>(bed: Bed): Need<Bed>[] {
  return TURNS.flatMap((turn) => {
    const plantings = bed.plantings.filter((p) => p.turn === turn && p.needLitres > 0);
    if (plantings.length === 0) return [];
    const total = (of: 'needLitres' | 'areaM2') => plantings.reduce((sum, p) => sum + p[of], 0);
    return [{ bed, turn, plantings, litres: total('needLitres'), areaM2: total('areaM2') }];
  });
}

const isNew = ({ plantings }: Need<BedWater>) => plantings.some(({ young }) => young);
/** 0 when something in it needs water today, or else the fewest days that anything can wait. */
const waits = ({ plantings }: Need<BedWater>) =>
  Math.min(...plantings.map(({ daysUntilWater }) => daysUntilWater ?? Number.POSITIVE_INFINITY));

/**
 * Turn by turn. Within one, new plants come first, because they are the first to die, then what is
 * dry before what soon will be. After that comes the smallest patch of ground, so that a few cans
 * help as many crops as they can. The litres that it lacks would do as well at the start, but they
 * change with every can, and so would the order.
 */
const byNeed = (a: Need<BedWater>, b: Need<BedWater>): number =>
  a.turn - b.turn ||
  Number(isNew(b)) - Number(isNew(a)) ||
  Math.sign(waits(a) - waits(b)) || // two that never need it are alike
  a.areaM2 - b.areaM2;

/**
 * Plans a round of the beds that ask for water. With a limit, in cans or minutes, it goes to what
 * needs it most until it is used up, and the last bed gets what is left.
 */
export function planRound<Bed extends BedWater>(
  beds: readonly Bed[],
  defaults: Defaults,
  most = Number.POSITIVE_INFINITY,
): RoundPlan<Bed> {
  const queue = beds.flatMap(needsOf).sort(byNeed);
  const stops = new Map<Bed, Stop<Bed>>();
  const next = new Set<Bed>();
  let left = most;
  for (const { bed, plantings, litres } of queue) {
    if (left <= 0) {
      next.add(bed);
      continue;
    }
    const before = stops.get(bed);
    const wanted = (before?.litres ?? 0) + litres;
    const soakUnits = unitsFor(wanted, defaults);
    const units = Math.min(soakUnits, (before?.units ?? 0) + left);
    const isPart = units < soakUnits;
    if (isPart) next.add(bed);
    const all = [...(before?.plantings ?? []), ...plantings];
    // It is a good soak of the bed when it is enough for everything there that asks for water.
    const isSoak = !isPart && bed.plantings.every((p) => p.needLitres === 0 || all.includes(p));
    stops.set(bed, {
      bed,
      plantings: all,
      litres: isPart ? litresIn(units, defaults) : wanted,
      units,
      soakUnits: isPart ? soakUnits : null,
      choice: isSoak ? { kind: 'soak' } : choiceOf(units, defaults),
    });
    left -= units - (before?.units ?? 0);
  }
  const done = [...stops.values()];
  return {
    stops: done,
    units: done.reduce((sum, stop) => sum + stop.units, 0),
    litres: done.reduce((sum, stop) => sum + stop.litres, 0),
    next: [...next],
    urgentUnits: queue
      .filter(({ turn }) => turn === 0)
      .reduce((sum, { litres }) => sum + unitsFor(litres, defaults), 0),
  };
}
