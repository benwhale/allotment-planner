/** How much of a bed a crop asks for. */
import { localBedShape } from '../geometry';
import { shareOfBed } from '../grow-list';
import { strips } from '../grow-list/slot';
import { usualRepeat } from '../grow-list/stand';
import { withVariety } from '../schedule';
import { type Fit, fitPlants, spacingOf, usualLayout } from '../spacing';
import type { GrowItem, Rect, Shape } from '../types';
import { cut, isWhole, PARTS, type Part } from './parts';
import type { Site } from './sites';
import type { Wanted } from './timing';

/** A bed is shared out in these: a strip, then a quarter, a third, a half and so on. */
const SIZES = [1, 2, 3, 4, 6, 8, 9, 12] as const;

/** Sweetcorn is pollinated by the wind, so it needs a block of at least three by three. */
const LEAST_IN_BLOCK = 9;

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

/** All of its sowings together, in beds of the usual size. */
export function askedShare(
  { item: { succession, amount: listed }, crop }: Pick<Wanted, 'item' | 'crop'>,
  amount: Amount | undefined = listed,
): number {
  const share = shareOfBed(crop, { amount, succession });
  return succession ? Math.min(1, share * usualRepeat(crop).times) : share;
}

/** How many twelfths of a bed a crop gets there, or null when not even a few plants fit in. */
export function sizeIn(
  wanted: Wanted,
  { ground, areaM2 }: Pick<Site, 'ground' | 'areaM2'>,
  bedM2: number,
  amount: Amount | undefined = wanted.item.amount,
): number | null {
  const asked = (askedShare(wanted, amount) * bedM2 * PARTS) / areaM2;
  const least = leastIn(wanted, ground);
  if (least === null) return null;
  return SIZES.find((size) => size >= least && size >= Math.min(PARTS, asked) - 0.5) ?? PARTS;
}

function leastIn({ item, crop: plain, variety }: Wanted, ground: Rect): number | null {
  const crop = withVariety(plain, variety);
  const layout = usualLayout(crop);
  const times = item.succession ? usualRepeat(crop).times : 1;
  const least = layout === 'block' ? LEAST_IN_BLOCK : 1;
  return (
    SIZES.find((size) => {
      const { tight, capacity } = fitPlants(
        cut(ground, { from: 0, to: size }),
        spacingOf(crop),
        layout,
      );
      return !tight && capacity >= least * times;
    }) ?? null
  );
}

/** The ground of one sowing. */
export interface Plot {
  /** Bed-local. Undefined for all of the bed. */
  region: Shape | undefined;
  fit: Fit;
}

/** The ground of each sowing of a crop, side by side in its part of a bed. */
export function plotsFor(
  { crop, variety }: Pick<Wanted, 'crop' | 'variety'>,
  { bed, ground }: Pick<Site, 'bed' | 'ground'>,
  part: Part,
  sowings: number,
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
    return { region, fit: turned.capacity > usual.capacity ? turned : usual };
  });
}
