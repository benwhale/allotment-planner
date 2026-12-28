/** How much was picked: of one harvest in words, and several added up. */
import { listOf, plural } from '../reasons';
import type { Harvest } from '../types';

type Rough = Extract<Harvest['quantity'], { kind: 'rough' }>['size'];

export interface Amount {
  g: number;
  count: number;
  rough: Record<Rough, number>;
}

/** Everything that was picked, together. */
export function sumOf(harvests: readonly Pick<Harvest, 'quantity'>[]): Amount {
  const sum: Amount = { g: 0, count: 0, rough: { trug: 0, bowl: 0, handful: 0 } };
  for (const { quantity } of harvests) {
    if (quantity.kind === 'g') sum.g += quantity.g;
    else if (quantity.kind === 'count') sum.count += quantity.n;
    else sum.rough[quantity.size]++;
  }
  return sum;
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
