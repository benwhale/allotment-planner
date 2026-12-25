/** How much was picked: of one harvest in words, and added up by crop. */
import type { Catalogue } from '@/data/crops';
import { yearOf } from '@/domain/dates';
import { listOf, plural } from '@/domain/reasons';
import type { Crop, Harvest, Planting, Tree } from '@/domain/types';

type Rough = Extract<Harvest['quantity'], { kind: 'rough' }>['size'];

export interface Amount {
  g: number;
  count: number;
  rough: Record<Rough, number>;
}

const nothing = (): Amount => ({ g: 0, count: 0, rough: { trug: 0, bowl: 0, handful: 0 } });

function add(to: Amount, quantity: Harvest['quantity']): void {
  if (quantity.kind === 'g') to.g += quantity.g;
  else if (quantity.kind === 'count') to.count += quantity.n;
  else to.rough[quantity.size]++;
}

/** '850 g' or '2.4 kg' */
const weight = (g: number) =>
  g < 1000 ? `${Math.round(g)} g` : `${Number((g / 1000).toFixed(1))} kg`;

/** '2 trugs, 1 bowl and 1.2 kg'. Amounts that cannot be added up stay side by side. */
export function totalWords({ g, count, rough }: Amount): string {
  const parts = (['trug', 'bowl', 'handful'] as const)
    .filter((size) => rough[size] > 0)
    .map((size) => plural(rough[size], size));
  if (count > 0) parts.push(`${count} picked`);
  if (g > 0) parts.push(weight(g));
  return listOf(parts, 'and');
}

/** Of one harvest: 'a bowl', '12' or '850 g' */
export function amountWords(quantity: Harvest['quantity']): string {
  if (quantity.kind === 'rough') return `a ${quantity.size}`;
  return quantity.kind === 'g' ? weight(quantity.g) : `${quantity.n}`;
}

export interface CropTotal {
  crop: Crop;
  times: number;
  amount: Amount;
}

/** What each crop gave in a year, from every bed and tree. The one picked most often comes first. */
export function harvestTotals(
  harvests: readonly Harvest[],
  year: number,
  {
    plantings,
    trees,
    library,
  }: { plantings: readonly Planting[]; trees: readonly Tree[]; library: Catalogue },
): CropTotal[] {
  const cropOf = new Map([...plantings, ...trees].map(({ id, cropId }) => [id, cropId]));
  const totals = new Map<string, CropTotal>();
  for (const { plantingId, treeId, date, quantity } of harvests) {
    if (yearOf(date) !== year) continue;
    const crop = library.crop(cropOf.get(plantingId ?? treeId ?? '') ?? '');
    if (!crop) continue;
    const total = totals.get(crop.id) ?? { crop, times: 0, amount: nothing() };
    total.times++;
    add(total.amount, quantity);
    totals.set(crop.id, total);
  }
  return [...totals.values()].sort(
    (a, b) => b.times - a.times || a.crop.name.localeCompare(b.crop.name, 'en'),
  );
}

/** The years that have harvests, and this one, the latest first. */
export const harvestYears = (harvests: readonly Harvest[], thisYear: number): number[] =>
  [...new Set([thisYear, ...harvests.map(({ date }) => yearOf(date))])].sort((a, b) => b - a);
