/** What UK growers weighed, for the ground that so many plants stand on. */
import type { Crop } from '../types';

/** Kilograms from a square metre in a year. Half of the growers are between `low` and `high`. */
interface Weighed {
  low: number;
  middle: number;
  high: number;
}

const kg = (low: number, middle: number, high: number): Weighed => ({ low, middle, high });

const beans = kg(0.91, 1.89, 3.38);
// Most of it was sprouting broccoli, and some was calabrese.
const broccoli = kg(0.25, 0.73, 1.26);
const cabbage = kg(0.86, 1.94, 3.52);
const kale = kg(0.28, 0.82, 1.57);
const potatoes = kg(1.41, 2.58, 4.27);
const turnipsAndSwedes = kg(0.85, 1.5, 3.17);

/**
 * Worked out from MYHarvest, University of Sheffield, 2017 to 2022, outdoors (docs/research/09 §5.4).
 * Only for the crops for which the app has a weight of its own, and that growers sent in enough of.
 */
const WEIGHED: Readonly<Record<string, Weighed>> = {
  beetroot: kg(1.25, 2.74, 5.32),
  'broad-bean': kg(0.71, 1.44, 2.81),
  'brussels-sprouts': kg(0.34, 0.82, 1.73),
  calabrese: broccoli,
  carrot: kg(1.03, 2.25, 4.85),
  'cavolo-nero': kale,
  chard: kg(0.56, 1.5, 3.02),
  'climbing-french-bean': beans,
  'dwarf-french-bean': beans,
  kale,
  leek: kg(0.43, 1.06, 2.3),
  onion: kg(0.9, 1.67, 3.05),
  parsnip: kg(1.1, 2.55, 4.6),
  pea: kg(0.47, 0.96, 2),
  'potato-first-early': potatoes,
  'potato-second-early': potatoes,
  'potato-maincrop': potatoes,
  'purple-sprouting-broccoli': broccoli,
  'red-cabbage': cabbage,
  rhubarb: kg(1.26, 2.5, 4.54),
  'runner-bean': kg(1.9, 3.46, 6),
  'spring-cabbage': cabbage,
  'summer-cabbage': cabbage,
  'summer-sprouting-broccoli': broccoli,
  swede: turnipsAndSwedes,
  tomato: kg(1.95, 4, 7.43),
  turnip: turnipsAndSwedes,
  'winter-cabbage': cabbage,
};

/** What growers get from the ground of so many plants, in kilograms. Null where nobody knows. */
export function growersGet(
  { id, spacing }: Pick<Crop, 'id' | 'spacing'>,
  plants: number,
): Weighed | null {
  const each = WEIGHED[id];
  if (!each) return null;
  const { inRowCm, betweenRowCm, perStation = 1 } = spacing;
  const m2 = (plants * inRowCm * betweenRowCm) / perStation / 10_000;
  return { low: each.low * m2, middle: each.middle * m2, high: each.high * m2 };
}

/** Less than this is not worth a word. */
const LEAST_KG = 0.25;

/**
 * 'Half of UK growers get about 0.2 to 1.3 kg from that much ground.' Empty for next to nothing, and
 * null where nobody knows.
 */
export function growersWords(crop: Pick<Crop, 'id' | 'spacing'>, plants: number): string | null {
  const weighed = growersGet(crop, plants);
  if (!weighed) return null;
  const { low, high } = weighed;
  if (high < LEAST_KG) return '';
  return `Half of UK growers get about ${rounded(low)} to ${rounded(high)} kg from that much ground.`;
}

const rounded = (amount: number): number =>
  amount < 3 ? Math.max(0.1, Math.round(amount * 10) / 10) : Math.round(amount);
