/**
 * Finds the arrangement of crops that comes to the most, within a fixed amount of work. It starts by
 * giving each crop its best place, the most demanding first. Then it takes a few out again and puts
 * them back in another order, over and over. The same plot and the same list always give the same
 * answer.
 */
import { daysBetween } from '../dates';
import type { Arrangement, Arranger, Entry } from './arrange';
import { PARTS, type Part } from './parts';

/** How many twelfths of a bed a crop needs, or null where it cannot go. */
export type SizeOf = (crop: number, site: number) => number | null;

export interface SearchOptions {
  sizeOf: SizeOf;
  /** Those that stay where they are. */
  kept: ReadonlyMap<number, { site: number; part: Part }>;
  /** Those that are to get a place. */
  free: readonly number[];
  /** What a place for a crop is worth. The dearest choose first. */
  worthOf: (crop: number) => number;
  /** How many arrangements of a bed it may work out. */
  budget?: number;
}

/**
 * Enough for a list to come out well when some of its crops ask for a whole bed. With half of this,
 * beds stood empty in spring while crops waited for others. It takes a phone about a second.
 */
const budgetFor = (crops: number) => Math.min(14_000, 20 * crops ** 2);
/** It stops when this many tries in a row have found nothing better. */
const PATIENCE = 800;
/** At first it also goes on from something that is this much worse, to get out of a dead end. */
const LEEWAY = 40;
/** How often it sets out to find a place for a crop that has none. */
const AIM = 0.4;
/** Otherwise it takes out all of two beds, or a few crops from anywhere: this many at least. */
const MIN_OUT = 2;
const MORE_OUT = 5;
/** Points are sums of fractions. */
const HAIR = 1e-6;

export function search(
  arranger: Arranger,
  { sizeOf, kept, free, worthOf, budget = budgetFor(free.length) }: SearchOptions,
): Arrangement {
  const { sites, wanted } = arranger;
  const pointsOf = (beds: Arrangement) =>
    beds.reduce((sum, entries, site) => {
      const worths = entries.reduce((s, { crop }) => s + worthOf(crop), 0);
      // One crop can be in the way of another once those that kept them apart are out.
      return sum + worths + (arranger.settle(site, entries)?.points ?? -Infinity);
    }, 0);
  const withAll = (beds: Arrangement, crops: readonly number[]) =>
    crops.reduce((so, crop) => {
      const found = placeFor(arranger, so, crop, sizeOf);
      return found ? withOne(so, found) : so;
    }, beds);

  const empty = sites.map((_, site) =>
    [...kept].flatMap(([crop, place]) => (place.site === site ? { crop, part: place.part } : [])),
  );
  // Those that need the most ground for the longest are the hardest to find a place for.
  const load = new Map(free.map((crop) => [crop, loadOf(arranger, crop, sizeOf)]));
  const inOrder = (crops: Iterable<number>, weigh: (load: number, crop: number) => number) =>
    [...crops]
      .map((crop) => ({ crop, worth: worthOf(crop), load: weigh(load.get(crop) ?? 0, crop) }))
      .sort((a, b) => b.worth - a.worth || b.load - a.load || a.crop - b.crop)
      .map(({ crop }) => crop);

  let now = withAll(
    empty,
    inOrder(free, (n) => n),
  );
  let points = pointsOf(now);
  let best = { beds: now, points };
  const random = randomFrom(wanted.length);
  const oneOf = <T>(all: readonly T[]): T => all[Math.floor(random() * all.length)] as T;
  const start = arranger.effort();
  for (let idle = 0; idle < PATIENCE && free.length > 1; idle++) {
    const left = 1 - (arranger.effort() - start) / budget;
    if (left <= 0) break;
    const there = new Set(now.flat().map(({ crop }) => crop));
    const missing = free.filter((crop) => !there.has(crop) && load.get(crop));
    const out = new Set(missing);
    const clear = (beds: Arrangement[number]) => {
      for (const { crop } of beds) if (!kept.has(crop)) out.add(crop);
    };
    let first: number | null = null;
    if (missing.length > 0 && random() < AIM) {
      // One that has no place goes into a bed before all that was there.
      first = oneOf(missing);
      clear(oneOf(now.filter((_, site) => sizeOf(first as number, site) !== null)));
    } else if (random() < 0.5) {
      clear(oneOf(now));
      clear(oneOf(now));
    } else {
      for (let n = MIN_OUT + Math.floor(random() * MORE_OUT); n > 0; n--) out.add(oneOf(free));
    }
    const isOut = ({ crop }: Entry) => out.has(crop);
    const rest = now.map((entries) =>
      entries.some(isOut) ? entries.filter((entry) => !isOut(entry)) : entries,
    );
    const next = withAll(
      rest,
      inOrder(out, (n, crop) => (crop === first ? Infinity : n * (0.4 + 1.2 * random()))),
    );
    const nextPoints = pointsOf(next);
    if (nextPoints < points + LEEWAY * left * Math.log(random() + HAIR)) continue;
    [now, points] = [next, nextPoints];
    if (points > best.points + HAIR) {
      best = { beds: now, points };
      idle = -1;
    }
  }
  return best.beds;
}

export interface Found {
  site: number;
  entry: Entry;
  /** What the bed comes to with it, less what it came to without. */
  gain: number;
}

export const withOne = (
  beds: Arrangement,
  { site, entry }: Pick<Found, 'site' | 'entry'>,
): Arrangement => beds.map((entries, i) => (i === site ? [...entries, entry] : entries));

/** The best place for a crop, in one of the beds or in any of them, with the others as they are. */
export function placeFor(
  arranger: Arranger,
  beds: Arrangement,
  crop: number,
  sizeOf: SizeOf,
): Found | null {
  let best: Found | null = null;
  for (const [site, entries] of beds.entries()) {
    const size = sizeOf(crop, site);
    if (size === null) continue;
    const before = arranger.settle(site, entries)?.points ?? 0;
    const own = partsFor(arranger, site, entries, size);
    const parts = new Map(
      [...own, ...arranger.sharedParts(site, entries, crop)].map((part) => [
        `${part.from} ${part.to}`,
        part,
      ]),
    );
    for (const part of parts.values()) {
      const entry = { crop, part };
      const after = arranger.settleWith(site, entries, entry);
      if (!after) continue;
      const gain = after.points - before;
      if (!best || gain > best.gain + HAIR) best = { site, entry, gain };
    }
  }
  return best;
}

/** Beside the end of the bed or beside something else, so that no strips are left over. */
export function partsFor(
  { sites }: Pick<Arranger, 'sites'>,
  site: number,
  entries: readonly Entry[],
  size: number,
): Part[] {
  const edges = new Set([0, PARTS]);
  for (const { mask } of sites[site]?.standing ?? []) {
    for (let n = 1; n < PARTS; n++) if (((mask >> (n - 1)) & 1) ^ ((mask >> n) & 1)) edges.add(n);
  }
  for (const { part } of entries) edges.add(part.from).add(part.to);
  const starts = new Set([...edges].flatMap((edge) => [edge, edge - size]));
  return [...starts]
    .filter((from) => from >= 0 && from + size <= PARTS)
    .sort((a, b) => a - b)
    .map((from) => ({ from, to: from + size }));
}

/** The ground that a crop needs, times how long for. */
function loadOf({ sites, usual }: Arranger, crop: number, sizeOf: SizeOf): number {
  const sizes = sites.flatMap((_, site) => sizeOf(crop, site) ?? []);
  const { best } = usual(crop);
  return best && sizes.length > 0 ? Math.min(...sizes) * daysBetween(best.from, best.until) : 0;
}

/** Numbers between 0 and 1 that are the same each time, so that the same question has one answer. */
function randomFrom(seed: number): () => number {
  let state = seed + 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
