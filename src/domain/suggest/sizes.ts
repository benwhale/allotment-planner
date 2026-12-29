/** How much of a bed a crop asks for. */
import { localBedShape } from '../geometry';
import { shareOfBed } from '../grow-list';
import { type HowMuch, LEAST_IN_BLOCK, plantsEach } from '../grow-list/numbers';
import { strips } from '../grow-list/slot';
import { usualRepeat } from '../grow-list/stand';
import { withVariety } from '../schedule';
import { type Fit, fitPlants, regionForCount, spacingOf, usualLayout } from '../spacing';
import type { GrowItem, Rect, Shape } from '../types';
import { cut, isWhole, PARTS, type Part } from './parts';
import type { Site } from './sites';
import type { Wanted } from './timing';

/** A bed is shared out in these: a strip, then a quarter, a third, a half and so on. */
export const SIZES = [1, 2, 3, 4, 6, 8, 9, 12] as const;

export type Amount = NonNullable<GrowItem['amount']>;

/** From the least to the most. */
export const AMOUNTS: readonly Amount[] = ['little', 'some', 'lots'];

/** Three metres by 1.2, for a plot that has no bed yet. */
const USUAL_BED_M2 = 3.6;

/** The size of an ordinary bed of the plot, which is what an amount is a share of. */
export function usualBedM2(sites: readonly Pick<Site, 'areaM2'>[]): number {
  const areas = sites.map(({ areaM2 }) => areaM2).sort((a, b) => a - b);
  return areas[Math.floor(areas.length / 2)] ?? USUAL_BED_M2;
}

/** What the sizes of the crops go by. */
export interface Scale {
  /** The size of an ordinary bed of the plot. */
  bedM2: number;
  /** How many people the plot feeds. Undefined where nobody has said. */
  household: number | undefined;
}

const TIMES: Readonly<Record<Amount, number>> = { little: 0.5, some: 1, lots: 2 };

/** What is asked for, or another amount of it: half of 'some' plants is a little. */
function askedOf(
  { amount: listed = 'some', plants, succession }: HowMuch,
  amount = listed,
): HowMuch {
  if (plants === undefined) return { amount, succession };
  const times = TIMES[amount] / TIMES[listed];
  return { plants: Math.max(1, Math.round(plants * times)), succession };
}

/** The plants of each sowing, or null for a crop that goes by the ground. */
export const plantsAsked = (
  { item, crop }: Pick<Wanted, 'item' | 'crop'>,
  household: number | undefined,
  amount?: Amount,
): number | null => plantsEach(crop, askedOf(item, amount), household);

const timesOf = ({ item, crop }: Pick<Wanted, 'item' | 'crop'>): number =>
  item.succession ? usualRepeat(crop).times : 1;

/** All of its sowings together, in beds of the usual size, and never more than one. */
export function askedShare(wanted: Wanted, { bedM2, household }: Scale, amount?: Amount): number {
  const { item, crop, variety } = wanted;
  const plants = plantsAsked(wanted, household, amount);
  if (plants === null) {
    return Math.min(1, shareOfBed(crop, askedOf(item, amount)) * timesOf(wanted));
  }
  const { inRowCm, betweenRowCm, perStation = 1 } = spacingOf(withVariety(crop, variety));
  const eachM2 = (inRowCm * betweenRowCm) / perStation / 10_000;
  return Math.min(1, (plants * timesOf(wanted) * eachM2) / bedM2);
}

/** Nobody misses one plant in ten, and a size that nearly does leaves room for another crop. */
const NEARLY_ALL = 0.9;

/**
 * The beds of a plot are much alike, and every crop is tried in each of them for two seasons. Trying
 * out where the plants would stand is most of that work, so what came of it is kept, by all that it
 * depends on. Where on the plot the ground lies makes no difference.
 */
const tried = new Map<string, number | null>();
const MOST_TRIED = 5000;

function once<T extends number | null>(asked: readonly unknown[], tryOut: () => T): T {
  const key = JSON.stringify(asked);
  const known = tried.get(key);
  if (known !== undefined) return known as T;
  if (tried.size >= MOST_TRIED) tried.clear();
  const found = tryOut();
  tried.set(key, found);
  return found;
}

/** How many twelfths of a bed a crop gets there, or null when not even a few plants fit in. */
export function sizeIn(
  wanted: Wanted,
  site: Pick<Site, 'bed' | 'ground' | 'areaM2'>,
  scale: Scale,
  amount?: Amount,
): number | null {
  const least = leastIn(wanted, site.ground);
  if (least === null) return null;
  const plants = plantsAsked(wanted, scale.household, amount);
  if (plants !== null) return sizeFor(wanted, site.ground, plants);
  const asked = (askedShare(wanted, scale, amount) * scale.bedM2 * PARTS) / site.areaM2;
  return SIZES.find((size) => size >= least && size >= Math.min(PARTS, asked) - 0.5) ?? PARTS;
}

/** Room for so many plants in each sowing, and never a strip that is narrower than a row of them. */
function sizeFor(wanted: Wanted, ground: Rect, plants: number): number {
  const crop = withVariety(wanted.crop, wanted.variety);
  const count = Math.ceil(plants * NEARLY_ALL);
  const [spacing, layout, times] = [spacingOf(crop), usualLayout(crop), timesOf(wanted)];
  return once(['for', ground.w, ground.h, spacing, layout, count, times], () => {
    const each = regionForCount(ground, spacing, layout, count)?.region;
    if (!each) return PARTS;
    const isLong = ground.w >= ground.h;
    const [length, whole] = isLong ? [each.w, ground.w] : [each.h, ground.h];
    return SIZES.find((size) => Math.floor((whole * size) / PARTS / times) >= length) ?? PARTS;
  });
}

/**
 * The most plants for each sowing for which a part of that size would be picked, up to so many. Null
 * where there are none, or too few to be of use.
 */
export function mostIn(
  wanted: Wanted,
  site: Pick<Site, 'bed' | 'ground'>,
  size: number,
  asked: number,
): number | null {
  const plots = plotsFor(wanted, site, { from: 0, to: size }, timesOf(wanted));
  const most = Math.min(asked, ...plots.map(({ fit }) => fit.capacity));
  const least = usualLayout(wanted.crop) === 'block' ? Math.min(asked, LEAST_IN_BLOCK) : 1;
  for (let count = most; count >= least; count--) {
    if (sizeFor(wanted, site.ground, count) <= size) return count;
  }
  return null;
}

/** So few of the plants that were asked for that somebody would want to know. */
export const isShort = (plants: number, asked: number | null): boolean =>
  asked !== null && plants < asked * 0.85;

function leastIn({ item, crop: plain, variety }: Wanted, ground: Rect): number | null {
  const crop = withVariety(plain, variety);
  const layout = usualLayout(crop);
  const times = timesOf({ item, crop });
  const spacing = spacingOf(crop);
  const least = layout === 'block' ? LEAST_IN_BLOCK : 1;
  return once(['least', ground.w, ground.h, spacing, layout, least * times], () => {
    const isEnough = (size: number) => {
      const { tight, capacity } = fitPlants(cut(ground, { from: 0, to: size }), spacing, layout);
      return !tight && capacity >= least * times;
    };
    return SIZES.find(isEnough) ?? null;
  });
}

/** The ground of one sowing. */
export interface Plot {
  /** Bed-local. Undefined for all of the bed. */
  region: Shape | undefined;
  fit: Fit;
}

/**
 * The ground of each sowing of a crop, side by side in its part of a bed, with so many plants in it
 * or as many as there is room for.
 */
export function plotsFor(
  { crop, variety }: Pick<Wanted, 'crop' | 'variety'>,
  { bed, ground }: Pick<Site, 'bed' | 'ground'>,
  part: Part,
  sowings: number,
  plants?: number | null,
): Plot[] {
  // As its usual support has it: beans on canes stand in pairs of rows.
  const spacing = spacingOf(withVariety(crop, variety));
  const layout = usualLayout(crop);
  const all = isWhole(part) && sowings === 1 ? undefined : cut(ground, part);
  return (all && sowings > 1 ? strips(all, sowings) : [all]).map((region) => {
    const shape = region ?? localBedShape(bed.shape);
    const usual = fitPlants(shape, spacing, layout);
    // With the rows the other way, if there is room for more like that.
    const rowDirectionDeg = (usual.rowDirectionDeg + 90) % 180;
    const turned = fitPlants(shape, spacing, layout, { rowDirectionDeg });
    const fit = turned.capacity > usual.capacity ? turned : usual;
    if (plants == null) return { region, fit };
    const plantCount = Math.min(plants, fit.capacity);
    const options = { rowDirectionDeg: fit.rowDirectionDeg, plantCount };
    return { region, fit: fitPlants(shape, spacing, layout, options) };
  });
}
