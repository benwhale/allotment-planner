/** Where in a bed each sowing of a crop goes, and how many plants that is. */
import { area, largestFreeRect, localBedShape, type Vec } from '../geometry';
import {
  type Fit,
  type FreeSpace,
  fitPlants,
  type Layout,
  mostPlants as mostPlantsIn,
  regionForCount,
  type Spacing,
  spacingOf,
} from '../spacing';
import type { Bed, Crop, Planting, Rect, Shape } from '../types';
import { USUAL_SHARES } from './index';
import { strips } from './slot';

export type Amount =
  /** Part of the ground that is free, for each sowing. Room for `before` plants is enough of it. */
  | { share: number; before?: number | undefined }
  /** Plants in each sowing. */
  | { plants: number }
  /** Drawn in the bed, for all sowings together. Each has `count` plants, or all it has room for. */
  | { region: Shape; count?: number | undefined }
  /** Where each of the sowings is in this bed already. */
  | { spots: readonly Spot[] };

/** The ground of a planting. */
export type Spot = Pick<Planting, 'region' | 'plantCount'>;

/** Crops that are sown little and often get part of the free ground, and the rest all of it. */
export const usualAmount = ({ id, succession }: Crop): { share: number } => ({
  share: succession && succession.maxSowings >= 4 ? (USUAL_SHARES[id] ?? 0.25) : 1,
});

/**
 * The same amount in other ground, or in another bed. One that has all of its bed gets all there is,
 * and one without a bed only has its number.
 */
export function asMuchAs(
  { region, plantCount }: Spot,
  bed: Pick<Bed, 'shape'> | undefined,
): Amount {
  if (plantCount && (region || !bed)) return { plants: plantCount };
  if (!region || !bed) return { share: 1, before: plantCount };
  return { share: Math.min(1, area(region) / area(localBedShape(bed.shape))) };
}

/** How a crop is to be set out, as far as anybody has said. */
export interface SetOut {
  spacing: Spacing;
  layout: Layout;
  amount: Amount;
  /** Rows run the other way from what suits the ground best. */
  isTurned?: boolean | undefined;
  /** What does not need all the ground goes to the end of it that is nearest to there, bed-local. */
  near?: Vec | undefined;
}

/**
 * What is stored of how a planting is set out. What is scattered has no number and no rows, and round
 * a wigwam there are no rows that could run one way or the other.
 */
export const setOut = ({
  pattern,
  count,
  rowDirectionDeg,
}: Fit): Pick<Planting, 'plantCount' | 'rowDirectionDeg'> =>
  pattern === 'scatter'
    ? { plantCount: undefined, rowDirectionDeg: undefined }
    : { plantCount: count, rowDirectionDeg: pattern === 'rings' ? undefined : rowDirectionDeg };

/** The ground of one sowing. Without a region it is the whole bed. */
export interface Plot {
  region?: Shape | undefined;
  fit: Fit;
}

/** Whether the rows of a planting run the other way from how they would by themselves. */
export function hasTurnedRows(
  planting: Pick<Planting, 'region' | 'rowDirectionDeg' | 'layout' | 'spacing' | 'support'>,
  crop: Pick<Crop, 'spacing' | 'height' | 'supports'> & { glyph?: Crop['glyph'] },
  bed: Pick<Bed, 'shape'>,
): boolean {
  const { region, rowDirectionDeg, layout } = planting;
  if (rowDirectionDeg === undefined) return false;
  const usual = fitPlants(region ?? localBedShape(bed.shape), spacingOf(crop, planting), layout);
  return usual.pattern !== 'rings' && rowDirectionDeg !== usual.rowDirectionDeg;
}

/** Areas are sampled, so an empty bed can seem to miss a sliver. */
const WHOLE = 0.995;

/**
 * The ground for each sowing, and the most plants that one of them has room for. A bed that is full
 * is shared, and the caller says so.
 */
export function allot(
  free: FreeSpace,
  times: number,
  bed: Pick<Bed, 'shape'>,
  setting: SetOut,
): { plots: Plot[]; mostPlants: number } {
  const { spacing, amount, layout, isTurned = false, near } = setting;
  const whole = localBedShape(bed.shape);
  const fill = (region: Shape | undefined, count?: number): Plot => {
    const plantCount = count === undefined ? {} : { plantCount: count };
    const usual = fitPlants(region ?? whole, spacing, layout, plantCount);
    if (!isTurned) return { region, fit: usual };
    const rowDirectionDeg = acrossIf(isTurned, usual.rowDirectionDeg);
    const options = { ...plantCount, rowDirectionDeg };
    return { region, fit: fitPlants(region ?? whole, spacing, layout, options) };
  };
  const roomIn = (region: Shape | undefined) => fill(region).fit.capacity;

  if ('spots' in amount) {
    const { spots } = amount;
    const anew = asMuchAs(spots[0] ?? {}, bed);
    const elsewhere = allot(free, times, bed, { ...setting, amount: anew });
    if (spots.length !== times) return elsewhere;
    const plots = spots.map(({ region, plantCount }) => fill(region, plantCount));
    const counts = plots.map(({ fit }) => fit.count);
    return { plots, mostPlants: Math.max(elsewhere.mostPlants, ...counts) };
  }
  const isDrawn = 'region' in amount;
  /** What was drawn stays as it is, however few plants are to go in it. */
  const inDrawn = (parts: Shape[], count: number | undefined) => {
    const mostPlants = Math.min(...parts.map(roomIn));
    const some = count === undefined ? undefined : Math.min(count, mostPlants);
    return { plots: parts.map((part) => fill(part, some)), mostPlants };
  };
  if (isDrawn && times === 1) return inDrawn([amount.region], amount.count);
  const isWhole = !isDrawn && times === 1 && (!free.largest || free.freeFraction >= WHOLE);
  const isAll = 'share' in amount && amount.share >= 1;
  const ground = isDrawn
    ? largestFreeRect(amount.region, [])
    : (free.largest ?? largestFreeRect(whole, []));
  if (!ground || (isAll && isWhole)) {
    const plots = Array.from({ length: times }, () => fill(undefined));
    return { plots, mostPlants: roomIn(undefined) };
  }

  // Strips side by side along the longer side, each with room for its share of the plants.
  const parts = strips(ground, times);
  if (isDrawn) return inDrawn(parts, amount.count);
  const [strip] = parts as [Rect, ...Rect[]];
  const most = roomIn(strip);
  const mostInRect = mostPlantsIn(strip, spacing, layout);
  const mostPlants = isWhole ? Math.max(mostInRect, roomIn(undefined)) : mostInRect;
  if (isAll) return { plots: parts.map((part) => fill(part)), mostPlants };
  const share = 'share' in amount ? Math.min(1, amount.share * times) : 1;
  const wanted =
    'plants' in amount ? Math.min(amount.plants, mostPlants) : Math.max(1, Math.ceil(most * share));
  // Beds that are not rectangles have corners where a few more can go.
  if (isWhole && wanted > mostInRect) return { plots: [fill(undefined, wanted)], mostPlants };
  const picked = regionForCount(strip, spacing, layout, wanted);
  const rowDirectionDeg = acrossIf(isTurned, picked?.rowDirectionDeg ?? 0);
  // As many plants as were asked for come before the way that their rows run.
  const turned =
    (isTurned && regionForCount(strip, spacing, layout, wanted, { rowDirectionDeg })) || picked;
  if (!turned) return { plots: parts.map((part) => fill(part)), mostPlants };
  const plantCount = 'plants' in amount ? { plantCount: wanted } : {};
  const first =
    near && isAtFarEnd(ground, near)
      ? fromFarEnd(turned.region, ground, parts.length)
      : turned.region;
  const plots = parts.map((_, i) => {
    const region = shifted(first, ground, i);
    const options = { rowDirectionDeg: turned.rowDirectionDeg, ...plantCount };
    return { region, fit: fitPlants(region, spacing, layout, options) };
  });
  return { plots, mostPlants };
}

const acrossIf = (isTurned: boolean, deg: number): number => (isTurned ? (deg + 90) % 180 : deg);

const isLong = ({ w, h }: Rect) => w >= h;

/** Whether a place is in the second half of a piece of ground, along its longer side. */
const isAtFarEnd = (ground: Rect, { x, y }: Vec): boolean =>
  isLong(ground) ? x > ground.x + ground.w / 2 : y > ground.y + ground.h / 2;

/** The first of several equal strips that lie next to each other up to the far end of the ground. */
const fromFarEnd = (strip: Rect, ground: Rect, times: number): Rect =>
  isLong(ground)
    ? { ...strip, x: ground.x + ground.w - strip.w * times }
    : { ...strip, y: ground.y + ground.h - strip.h * times };

/** The nth of several equal strips that lie next to each other. */
function shifted(strip: Rect, ground: Rect, n: number): Rect {
  return isLong(ground)
    ? { ...strip, x: strip.x + strip.w * n }
    : { ...strip, y: strip.y + strip.h * n };
}
