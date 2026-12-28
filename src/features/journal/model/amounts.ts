/** How much was picked, added up by crop. */
import type { Catalogue } from '@/data/crops';
import { yearOf } from '@/domain/dates';
import { type Amount, sumOf } from '@/domain/results';
import type { Crop, Harvest } from '@/domain/types';
import { everything, type Things } from './entries';

export interface CropTotal {
  crop: Crop;
  times: number;
  amount: Amount;
}

/** What each crop gave in a year, from every bed and tree. The one picked most often comes first. */
export function harvestTotals(
  harvests: readonly Harvest[],
  year: number,
  { library, ...things }: Things & { library: Catalogue },
): CropTotal[] {
  const { plantingOf, treeOf } = everything(things);
  const picked = new Map<Crop, Harvest[]>();
  for (const harvest of harvests) {
    if (yearOf(harvest.date) !== year) continue;
    const source = plantingOf.get(harvest.plantingId ?? '') ?? treeOf.get(harvest.treeId ?? '');
    const crop = library.crop(source?.cropId ?? '');
    if (crop) picked.set(crop, [...(picked.get(crop) ?? []), harvest]);
  }
  return [...picked]
    .map(([crop, all]) => ({ crop, times: all.length, amount: sumOf(all) }))
    .sort((a, b) => b.times - a.times || a.crop.name.localeCompare(b.crop.name, 'en'));
}

/** The years that have harvests, and this one, the latest first. */
export const harvestYears = (harvests: readonly Harvest[], thisYear: number): number[] =>
  [...new Set([thisYear, ...harvests.map(({ date }) => yearOf(date))])].sort((a, b) => b - a);
