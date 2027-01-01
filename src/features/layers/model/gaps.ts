/** Which ground in a bed is free from a day on, and for how long. */
import { addDays, daysBetween, yearOf } from '@/domain/dates';
import { area, intersectionArea, translate, type Vec } from '@/domain/geometry';
import { keptFor } from '@/domain/grow-list/beds';
import { groundIn, type Neighbour } from '@/domain/grow-list/slot';
import { treesIn } from '@/domain/influences';
import { formatAbout, plural } from '@/domain/reasons/format';
import { cropNoun } from '@/domain/schedule';
import type { FreeSpace } from '@/domain/spacing';
import { isThereDuring } from '@/domain/spacing';
import type { Bed, ISODate, Rect, Tree } from '@/domain/types';
import type { Grown } from './grown';

export interface Gap {
  /** The largest free piece that is square, bed-local. */
  ground: Rect;
  /**
   * How much of the bed is free until `next`, or for good, from 0 to 1. That can be more than the one
   * piece.
   */
  share: number;
  /** What comes next on some of that piece, and when. Null when nothing is planned there. */
  next: { noun: string; from: ISODate } | null;
}

/** Ground that is free for less than this is no use to a crop. */
const LEAST_DAYS = 21;
/** A gap of this many weeks is as good as free for good. */
const LONG_WEEKS = 26;

/**
 * What a bed's plantings take of its ground, and when. `shift` is for a bed as it once lay, whose
 * corner was elsewhere.
 */
export const neighboursIn = (
  bedId: string,
  grown: readonly Grown[],
  shift: Vec | null = null,
): Neighbour[] =>
  grown.flatMap(({ planting, ctx, ground }) =>
    planting.bedId === bedId && ground
      ? [
          {
            id: planting.id,
            hostId: planting.hostId,
            region:
              shift && planting.region
                ? translate(planting.region, shift.x, shift.y)
                : planting.region,
            noun: cropNoun(ctx.crop),
            ...ground,
          },
        ]
      : [],
  );

/**
 * Beds for what stays, for trees or for seedlings are not looked at, nor are those that rest. One
 * with a tree in it is that tree's, whatever its settings say.
 */
export const isForCrops = (bed: Bed, trees: readonly Tree[]): boolean =>
  keptFor(bed, trees) === 'any' && treesIn(bed, trees).length === 0;

/**
 * The ground of a bed that is free in a period. It takes a while to work out and stays the same
 * from week to week, so each answer is kept by what stands there.
 */
export function freeGround(bed: Pick<Bed, 'shape'>, neighbours: readonly Neighbour[]) {
  const known = new Map<string, FreeSpace>();
  return (from: ISODate, until: ISODate | null): FreeSpace => {
    const there = neighbours.filter((n) => isThereDuring(n, from, until));
    const key = there.map(({ id }) => id).join();
    const free = known.get(key) ?? groundIn({ bed, neighbours: there }, from, until);
    known.set(key, free);
    return free;
  };
}

/** Whether a crop will stand on a piece of ground. Each answer is kept, as those of `freeGround` are. */
export function onGround() {
  const known = new WeakMap<Rect, Map<string, boolean>>();
  return ({ id, region }: Neighbour, ground: Rect): boolean => {
    if (!region) return true;
    const answers = known.get(ground) ?? new Map<string, boolean>();
    known.set(ground, answers);
    const isOnIt = answers.get(id) ?? intersectionArea(region, ground) > area(ground) * 0.02;
    answers.set(id, isOnIt);
    return isOnIt;
  };
}

export function gapOn(
  bed: Pick<Bed, 'shape'>,
  neighbours: readonly Neighbour[],
  date: ISODate,
  freeIn = freeGround(bed, neighbours),
  isOnGround = onGround(),
): Gap | null {
  const { largest } = freeIn(date, addDays(date, LEAST_DAYS - 1));
  if (!largest) return null;
  const [next] = neighbours
    .flatMap((n) =>
      n.from !== null && n.from > date && isOnGround(n, largest) ? [{ ...n, from: n.from }] : [],
    )
    .sort((a, b) => a.from.localeCompare(b.from));
  return {
    ground: largest,
    share: freeIn(date, next ? addDays(next.from, -1) : null).freeFraction,
    next: next ? { noun: next.noun, from: next.from } : null,
  };
}

/** Whole weeks, or null for a gap that nothing ends soon. */
export function weeksFree({ next }: Gap, date: ISODate): number | null {
  const weeks = next ? Math.floor(daysBetween(date, next.from) / 7) : LONG_WEEKS;
  return weeks < LONG_WEEKS ? weeks : null;
}

const parts: readonly [number, string][] = [
  [0.12, 'A small part'],
  [0.25, 'About a quarter'],
  [0.33, 'About a third'],
  [0.5, 'About half'],
  [0.67, 'About two thirds'],
  [0.75, 'About three quarters'],
  [1, ''],
];

/** For a list: 'Free for 6 weeks, until leeks', 'About half free, and nothing is planned'. */
export function gapWords(gap: Gap | null, date: ISODate): string {
  if (!gap) return 'In use';
  const { next, share } = gap;
  const [, part] = parts.reduce((a, b) =>
    Math.abs(b[0] - share) < Math.abs(a[0] - share) ? b : a,
  );
  const free = part ? `${part} free` : 'Free';
  if (!next) return `${free}, and nothing is planned`;
  const weeks = weeksFree(gap, date);
  // Within a year the month is enough.
  const year = daysBetween(date, next.from) > 365 ? ` ${yearOf(next.from)}` : '';
  return weeks === null
    ? `${free} until ${next.noun} in ${formatAbout(next.from)}${year}`
    : `${free} for ${plural(weeks, 'week')}, until ${next.noun}`;
}
