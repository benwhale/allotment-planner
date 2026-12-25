/** Who is where in a bed, and when: free space on a day, and how it changes over the year. */
import { addDays } from '../dates';
import { area, freeArea, intersectionArea, largestFreeRect, localBedShape } from '../geometry';
import type { Bed, Crop, DateWindow, ISODate, Rect, Shape } from '../types';
import { growTogether } from './together';

/** Trees stand on the plot itself, so they take no ground in a bed. */
export const isForBeds = (crop: Pick<Crop, 'glyph'>): boolean => crop.glyph !== 'tree';

/** A planting's place in its bed over time. `schedule.groundPeriod` gives the dates. */
export interface Occupant {
  id: string;
  /** The one that it grows among. Those do not clash, nor do two that grow among the same. */
  hostId?: string | undefined;
  /** Bed-local. Absent = the whole bed. */
  region?: Shape | undefined;
  /** Null = already there. */
  from: ISODate | null;
  /** The first day it is gone. Null = it stays. */
  until: ISODate | null;
}

export interface FreeSpace {
  /** Square centimetres that nothing covers. */
  freeCm2: number;
  /** From 0 (full) to 1 (empty). */
  freeFraction: number;
  /** The largest upright free rectangle in bed-local coordinates. */
  largest: Rect | null;
}

const isThere = (o: Occupant, date: ISODate) =>
  (o.from === null || o.from <= date) && (o.until === null || date < o.until);

/** Overlaps a period that ends on, and includes, `to`. Null `to` = for good. */
export const isThereDuring = (o: Occupant, from: ISODate, to: ISODate | null) =>
  (o.until === null || o.until > from) && (to === null || o.from === null || o.from <= to);

function freeIn(local: Shape, occupants: readonly Occupant[]): FreeSpace {
  if (occupants.some((o) => !o.region)) return { freeCm2: 0, freeFraction: 0, largest: null };
  const taken = occupants.map((o) => o.region as Shape);
  const total = area(local);
  const freeCm2 = taken.length ? freeArea(local, taken) : total;
  return {
    freeCm2,
    freeFraction: total > 0 ? freeCm2 / total : 0,
    largest: largestFreeRect(local, taken),
  };
}

/** The free space in a bed on one day. */
export function bedOccupancy(
  bed: Pick<Bed, 'shape'>,
  occupants: readonly Occupant[],
  date: ISODate,
): FreeSpace & { present: Occupant[] } {
  const present = occupants.filter((o) => isThere(o, date));
  return { present, ...freeIn(localBedShape(bed.shape), present) };
}

/** The space that stays free for the whole of a period, which is what a new crop needs. */
export function freeDuring(
  bed: Pick<Bed, 'shape'>,
  occupants: readonly Occupant[],
  from: ISODate,
  to: ISODate | null,
): FreeSpace {
  return freeIn(
    localBedShape(bed.shape),
    occupants.filter((o) => isThereDuring(o, from, to)),
  );
}

export interface OccupancySpan extends FreeSpace, DateWindow {
  present: string[];
}

/**
 * The bed's story over a period, as spans between which something comes or goes. `to` is the last
 * day of each span.
 */
export function occupancyTimeline(
  bed: Pick<Bed, 'shape'>,
  occupants: readonly Occupant[],
  { from, to }: DateWindow,
): OccupancySpan[] {
  const local = localBedShape(bed.shape);
  const changes = new Set<ISODate>([from]);
  for (const o of occupants) {
    for (const date of [o.from, o.until]) {
      if (date !== null && date > from && date <= to) changes.add(date);
    }
  }
  const starts = [...changes].sort();
  return starts.map((start, i) => {
    const next = starts[i + 1];
    const present = occupants.filter((o) => isThere(o, start));
    return {
      from: start,
      to: next ? addDays(next, -1) : to,
      present: present.map((o) => o.id),
      ...freeIn(local, present),
    };
  });
}

/** All in one bed, whichever that is. */
const bedId = 'here';

/**
 * Plantings that would stand on the same ground at the same time as `candidate`, other than those
 * that it grows among.
 */
export function clashes(
  bed: Pick<Bed, 'shape'>,
  occupants: readonly Occupant[],
  candidate: Occupant,
): { id: string; sharedCm2: number }[] {
  const local = localBedShape(bed.shape);
  const mine = candidate.region ?? local;
  return occupants.flatMap((o) => {
    if (o.id === candidate.id) return [];
    const overlapsInTime =
      (o.until === null || candidate.from === null || o.until > candidate.from) &&
      (candidate.until === null || o.from === null || o.from < candidate.until);
    if (!overlapsInTime) return [];
    const theirs = o.region ?? local;
    const sharedCm2 = intersectionArea(mine, theirs);
    if (growTogether({ ...o, bedId }, { ...candidate, bedId })) return [];
    // Regions that only touch can seem to share a sliver, because areas are sampled.
    const sliver = Math.min(area(mine), area(theirs)) * 0.02;
    return sharedCm2 > sliver ? [{ id: o.id, sharedCm2 }] : [];
  });
}
