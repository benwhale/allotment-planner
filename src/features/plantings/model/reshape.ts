/** Gives what grows somewhere another space in its bed, or parts it in two. */
import { laterOf } from '@/domain/dates';
import { allot, usualAmount } from '@/domain/grow-list/plots';
import { groundIn, strips } from '@/domain/grow-list/slot';
import { isInBed, withVariety } from '@/domain/schedule';
import { fitOf, hostFirst, isPlaced, matesOf } from '@/domain/sharing';
import { clashes, type Fit, spacingOf } from '@/domain/spacing';
import type { Bed, Planting, Rect } from '@/domain/types';
import { type Grown, placeIn } from './grown';
import { grownAs } from './mix';
import type { Neighbour } from './propose';
import { spaceOf } from './space';

type Ground = Pick<Bed, 'shape'>;

/** One planting on its new ground. */
export interface Reshaped {
  /** As it is stored. */
  before: Grown;
  region: Planting['region'];
  /** Rows run on the way that they do, whatever would suit the new ground. */
  rowDirectionDeg: number | undefined;
  /** Undefined for what is scattered. */
  plantCount: number | undefined;
  fit: Fit;
  /** How many there were to be, when there is only room for fewer. */
  cutFrom?: number | undefined;
}

/** Whether any of a mix stands in the ground already, and is not only in pots or planned. */
export const isStanding = (mix: readonly Grown[]): boolean =>
  mix.some(({ status, expectation }) => status !== 'planned' && isInBed(expectation));

/** The planting with all that shares its ground, which goes where it goes: the main crop first. */
export const togetherWith = (grown: Grown, all: readonly Grown[]): Grown[] =>
  hostFirst([
    grown,
    ...matesOf(grown, all).filter(({ status }) => status !== 'cleared' && status !== 'failed'),
  ]);

/** Whether there are plants for two halves. */
export function canSplit(mix: readonly Grown[], bed: Ground): boolean {
  const [main] = mix;
  if (!main || !isPlaced(main)) return false;
  const { pattern, count } = fitOf(main, bed, mix);
  return pattern === 'scatter' || count > 1;
}

/**
 * How a mix stands in a space, or in each half of it. Ground that was full is full again. Anywhere
 * else no plants are added that nobody put there, and none are kept that have no room. What comes
 * `from` another bed, or from none, has as many plants here as it had, set out as suits this ground.
 */
export function reshape(
  mix: readonly Grown[],
  space: Rect,
  bed: Ground,
  { isSplit = false, from }: { isSplit?: boolean; from?: Ground | null } = {},
): Reshaped[][] {
  const parts = isSplit ? strips(space, 2) : [space];
  const { shape } = bed;
  const isMove = from !== undefined;
  const isWhole = shape.type === 'rect' && space.w >= shape.w && space.h >= shape.h && !isSplit;
  const wanted = new Map(
    mix.map((grown) => [
      grown,
      isMove ? countFrom(grown, mix, from) : countsIn(grown, mix, bed, parts.length),
    ]),
  );
  return parts.map((part, n) => {
    const region = isWhole ? undefined : part;
    let there = mix.map((grown) => {
      const { planting } = grown;
      const rowDirectionDeg = isMove ? undefined : directionOf(grown, mix, bed);
      const moved = { ...planting, region, rowDirectionDeg, plantCount: undefined };
      return grownAs({ ...grown, planting: moved });
    });
    // The main crop first, because the others stand round the plants that it still has.
    const stand = mix.map((before, i): Reshaped => {
      const asIt = there[i] as Grown;
      const room = fitOf(asIt, bed, there);
      const { rowDirectionDeg } = asIt.planting;
      const at = { before, region, rowDirectionDeg };
      if (!isPlaced(before)) {
        // Its time was missed, so it stands nowhere. All of it stays with the first part until it is
        // planned again.
        const plantCount = n === 0 ? before.planting.plantCount : 0;
        return { ...at, plantCount, fit: fitOf(asIt, bed, [asIt]) };
      }
      const most = wanted.get(before)?.[n];
      if (most === undefined) return { ...at, plantCount: countOf(room), fit: room };
      const plantCount = Math.min(most, room.capacity);
      const counted = grownAs({ ...asIt, planting: { ...asIt.planting, plantCount } });
      there = there.map((g, k) => (k === i ? counted : g));
      const cutFrom = plantCount < most ? most : undefined;
      return { ...at, plantCount, fit: fitOf(counted, bed, there), cutFrom };
    });
    // One squash among the sweetcorn cannot be in both parts.
    return n === 0 ? stand : stand.filter(({ plantCount }) => plantCount !== 0);
  });
}

function directionOf(grown: Grown, mix: readonly Grown[], bed: Ground): number | undefined {
  const { rowDirectionDeg } = grown.planting;
  if (rowDirectionDeg !== undefined) return rowDirectionDeg;
  const fit = fitOf(grown, bed, mix);
  return fit.pattern === 'rows' ? fit.rowDirectionDeg : undefined;
}

const countOf = ({ pattern, capacity }: Fit) => (pattern === 'scatter' ? undefined : capacity);

/** How many plants are to be in each part. Undefined for as many as there is room for. */
function countsIn(
  grown: Grown,
  mix: readonly Grown[],
  bed: Ground,
  parts: number,
): number[] | undefined {
  const { count, capacity, pattern } = fitOf(grown, bed, mix);
  if (pattern === 'scatter' || (count >= capacity && parts === 1)) return undefined;
  return Array.from({ length: parts }, (_, i) => Math.floor((count + parts - 1 - i) / parts));
}

/** How many there are to be moved. Undefined for what is scattered, and where nobody has said. */
function countFrom(grown: Grown, mix: readonly Grown[], from: Ground | null): number[] | undefined {
  const { layout, plantCount } = grown.planting;
  const count = from && layout !== 'broadcast' ? fitOf(grown, from, mix).count : plantCount;
  return count === undefined ? undefined : [count];
}

/** Where in another bed there is room for a mix by the time that it is there: where it begins. */
export function placeFor(
  mix: readonly Grown[],
  bed: Pick<Bed, 'id' | 'shape' | 'cover'>,
  from: Ground | null,
  all: readonly Grown[],
): Rect {
  const [main] = mix;
  const [plot] = main ? plotsFor(main, mix, bed, from, all) : [];
  return spaceOf({ sowings: [{ region: plot?.region }], room: null }, bed);
}

function plotsFor(
  main: Grown,
  mix: readonly Grown[],
  bed: Pick<Bed, 'id' | 'shape' | 'cover'>,
  from: Ground | null,
  all: readonly Grown[],
) {
  const { crop, planting, ground, ctx } = main;
  const rest = all.filter((g) => !mix.includes(g));
  const start = laterOf(ground?.from ?? ctx.today, ctx.today);
  const free = groundIn(placeIn(bed, rest, ctx), start, ground?.until ?? null);
  const [plants] = countFrom(main, mix, from) ?? [];
  return allot(free, 1, bed, {
    spacing: spacingOf(withVariety(crop, ctx.variety), planting),
    amount: plants === undefined ? usualAmount(crop) : { plants },
    layout: planting.layout,
  }).plots;
}

/** What else is on that ground at the same time. */
export function othersOn(
  mix: readonly Grown[],
  space: Rect,
  bed: Pick<Bed, 'id' | 'shape' | 'cover'>,
  all: readonly Grown[],
): Neighbour[] {
  const [first] = mix;
  if (!first) return [];
  const { frost, today } = first.ctx;
  const rest = all.filter((g) => !mix.includes(g));
  const { neighbours } = placeIn(bed, rest, { frost, today });
  const found = new Set(
    mix.flatMap(({ row: { id, hostId }, ground }) =>
      ground
        ? clashes(bed, neighbours, { id, hostId, region: space, ...ground }).map((o) => o.id)
        : [],
    ),
  );
  return neighbours.filter(({ id }) => found.has(id));
}
