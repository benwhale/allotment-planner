/** How many plants of a crop feed a household, from what a plant gives in a British garden. */
import type { Crop, GrowItem } from '../types';
import { usualRepeat } from './stand';

/** For a plot on which nobody has said how many it feeds. */
export const USUAL_HOUSEHOLD = 2;

interface Usual {
  /** What one person eats of it in a season, or from each sowing of a crop for `batches`. */
  each: number;
  /** What one plant gives, in the same unit: kilograms, unless `unit` says otherwise. */
  gives: number;
  /** What is counted and not weighed, in the plural. */
  unit?: string;
}

/**
 * What a plant gives is from the averages of Kings Seeds (docs/research/09 §5.4), with those for a
 * row shared out between the plants that stand in it at our spacing. How much people eat of it is
 * our own judgement.
 */
const EATEN: Readonly<Record<string, Usual>> = {
  asparagus: { each: 60, gives: 12, unit: 'spears' },
  aubergine: { each: 7, gives: 5, unit: 'aubergines' },
  beetroot: { each: 2.5, gives: 0.2 },
  'brussels-sprouts': { each: 1.5, gives: 1 },
  calabrese: { each: 2, gives: 0.5 },
  carrot: { each: 4, gives: 0.08 },
  cauliflower: { each: 1.5, gives: 0.75 },
  'cavolo-nero': { each: 2, gives: 1 },
  celeriac: { each: 1.5, gives: 0.3 },
  celery: { each: 5, gives: 1, unit: 'heads' },
  chard: { each: 1.5, gives: 0.27 },
  chicory: { each: 5, gives: 1, unit: 'heads' },
  'globe-artichoke': { each: 7, gives: 7, unit: 'heads' },
  'greenhouse-cucumber': { each: 12, gives: 12, unit: 'cucumbers' },
  'jerusalem-artichoke': { each: 3, gives: 2 },
  kale: { each: 2, gives: 1 },
  leek: { each: 3.6, gives: 0.18 },
  marrow: { each: 2, gives: 4, unit: 'marrows' },
  onion: { each: 3, gives: 0.1 },
  'outdoor-cucumber': { each: 8, gives: 8, unit: 'cucumbers' },
  parsnip: { each: 2.6, gives: 0.175 },
  'perpetual-spinach': { each: 1.5, gives: 0.23 },
  'purple-sprouting-broccoli': { each: 0.5, gives: 0.5 },
  'red-cabbage': { each: 1.8, gives: 0.9 },
  rhubarb: { each: 2, gives: 2 },
  'spring-cabbage': { each: 2, gives: 0.4 },
  'summer-cabbage': { each: 2.7, gives: 0.9 },
  'summer-sprouting-broccoli': { each: 1.5, gives: 0.5 },
  swede: { each: 1.4, gives: 0.28 },
  'sweet-pepper': { each: 12, gives: 6, unit: 'peppers' },
  sweetcorn: { each: 8, gives: 1.3, unit: 'cobs' },
  'winter-cabbage': { each: 2.7, gives: 0.9 },
  'winter-cauliflower': { each: 0.75, gives: 0.75 },
  // Eaten young, so each sowing has to be small.
  'florence-fennel': { each: 3, gives: 1, unit: 'bulbs' },
  kohlrabi: { each: 4, gives: 1, unit: 'kohlrabi' },
  'lettuce-hearting': { each: 4, gives: 1, unit: 'heads' },
  spinach: { each: 1, gives: 0.1 },
  turnip: { each: 1, gives: 0.16 },
};

/**
 * Where the number for two people comes first: the owner of this plot said so, or nobody has a figure
 * for what a plant gives. `gives` is there only to say what it comes to.
 */
const FOR_TWO: Readonly<Record<string, { plants: number; gives?: number; unit?: string }>> = {
  'potato-first-early': { plants: 20, gives: 0.55 },
  'potato-second-early': { plants: 12, gives: 0.65 },
  'potato-maincrop': { plants: 9, gives: 1.1 },
  tomato: { plants: 6, gives: 1.8 },
  'tomato-greenhouse': { plants: 6, gives: 3.5 },
  courgette: { plants: 3 },
  'broad-bean': { plants: 18, gives: 0.3 },
  'runner-bean': { plants: 14, gives: 0.9 },
  'climbing-french-bean': { plants: 14, gives: 0.37 },
  'dwarf-french-bean': { plants: 24, gives: 0.175 },
  pea: { plants: 60, gives: 0.023 },
  mangetout: { plants: 60 },
  chilli: { plants: 2 },
  'chinese-cabbage': { plants: 6, gives: 1, unit: 'heads' },
  endive: { plants: 6, gives: 1, unit: 'heads' },
  garlic: { plants: 40, gives: 1, unit: 'bulbs' },
  'lettuce-loose-leaf': { plants: 10 },
  'new-zealand-spinach': { plants: 3 },
  'pak-choi': { plants: 6, gives: 1, unit: 'heads' },
  pumpkin: { plants: 3 },
  radish: { plants: 40 },
  shallot: { plants: 20 },
  'spring-onion': { plants: 40, gives: 1, unit: 'spring onions' },
  // One row across a bed of 1.2 m: they are large, and mostly for winter salads.
  'winter-radish': { plants: 7 },
  'winter-squash': { plants: 3 },
};

/** These are picked young and all at once, so each sowing has as many as one that is made alone. */
const BATCHES: ReadonlySet<string> = new Set([
  'endive',
  'florence-fennel',
  'kohlrabi',
  'lettuce-hearting',
  'lettuce-loose-leaf',
  'pak-choi',
  'radish',
  'spinach',
  'spring-onion',
  'turnip',
]);

/** Sweetcorn is pollinated by the wind, so it needs a block of at least three by three. */
export const LEAST_IN_BLOCK = 9;
const leastOf = (id: string): number => (id === 'sweetcorn' ? LEAST_IN_BLOCK : 1);

/** Why so many plants are too few. Empty where they are not. */
export const tooFewWords = ({ id }: Pick<Crop, 'id'>, plants: number): string =>
  plants < leastOf(id) ? `Fewer than ${leastOf(id)} may not pollinate each other well.` : '';

/** What is said about how much of a crop there is to be. */
export type HowMuch = Pick<GrowItem, 'amount' | 'plants' | 'succession'>;

const TIMES = { little: 0.5, some: 1, lots: 2 } as const;

/** Whether the app thinks of a crop in plants. Herbs, flowers and leaves to cut go by the ground. */
export const isCounted = ({ id }: Pick<Crop, 'id'>): boolean => id in FOR_TWO || id in EATEN;

/**
 * The plants of each sowing that suit the household, whatever number its owner has set. Null for a
 * crop that goes by the ground. `times` is how often it is sown.
 */
export function usualPlants(
  { id }: Pick<Crop, 'id'>,
  { amount = 'some' }: Pick<HowMuch, 'amount'>,
  household: number = USUAL_HOUSEHOLD,
  times = 1,
): number | null {
  const fixed = FOR_TWO[id];
  const eaten = EATEN[id];
  const forOne = fixed ? fixed.plants / 2 : eaten ? eaten.each / eaten.gives : null;
  if (forOne === null) return null;
  const all = Math.max(leastOf(id), tidy(forOne * household * TIMES[amount]));
  return BATCHES.has(id) ? all : Math.max(1, Math.ceil(all / times));
}

/** The plants of each sowing: what the owner said, or else what suits the household. */
export const plantsEach = (
  crop: Pick<Crop, 'id' | 'succession'>,
  asked: HowMuch,
  household: number | undefined,
): number | null =>
  asked.plants ??
  usualPlants(crop, asked, household, asked.succession ? usualRepeat(crop).times : 1);

/** From 30 on, nobody counts more exactly than in fives. */
const tidy = (plants: number): number =>
  Math.max(1, plants < 30 ? Math.round(plants) : Math.round(plants / 5) * 5);

/** What so many plants should give, in kilograms unless there is a unit. */
export function yieldOf(
  { id }: Pick<Crop, 'id'>,
  plants: number,
): { amount: number; unit?: string } | null {
  const { gives, unit } = FOR_TWO[id] ?? EATEN[id] ?? {};
  if (gives === undefined) return null;
  return { amount: gives * plants, ...(unit && { unit }) };
}

/** About how much so many plants give: '11 kg' or '16 cobs'. Null where nobody has a figure. */
export function yieldWords(crop: Pick<Crop, 'id'>, plants: number): string | null {
  const { amount, unit } = yieldOf(crop, plants) ?? {};
  if (amount === undefined) return null;
  // One plant that gives one head says nothing that its number did not.
  if (unit) return amount === plants || amount < 1.5 ? null : `${Math.round(amount)} ${unit}`;
  if (amount < 0.25) return null;
  return `${amount < 3 ? Math.round(amount * 2) / 2 : Math.round(amount)} kg`;
}

// ── What the owner changes ───────────────────────────────────────────────────

/** What to store for a number that was set. The usual one is not kept, so it follows the household. */
export function askFor(
  crop: Pick<Crop, 'id' | 'succession'>,
  plants: number,
  { succession }: Pick<HowMuch, 'succession'>,
  household: number | undefined,
): Pick<HowMuch, 'amount' | 'plants'> {
  const isUsual = plants === plantsEach(crop, { succession }, household);
  return { amount: undefined, plants: isUsual ? undefined : plants };
}

/** The same amount sown again and again, or all at once. A number of their own is shared out anew. */
export function sownAgain(
  crop: Pick<Crop, 'id' | 'succession'>,
  { plants, succession: before = false }: HowMuch,
  isAgain: boolean,
): Pick<HowMuch, 'plants' | 'succession'> {
  const succession = isAgain || undefined;
  if (plants === undefined || BATCHES.has(crop.id) || isAgain === before)
    return { plants, succession };
  const { times } = usualRepeat(crop);
  return {
    plants: isAgain ? Math.ceil(plants / times) : Math.min(MOST, plants * times),
    succession,
  };
}

/** As many as can be asked for. */
export const MOST = 999;

/** One by one for a few, and quicker for many. */
export const stepFor = (plants: number): number => (plants < 30 ? 1 : plants < 100 ? 5 : 10);
