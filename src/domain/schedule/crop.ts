/** Questions about a crop, its variety and the way it is grown that dates depend on. */
import { daysBetween, onYear } from '../dates';
import {
  type Crop,
  type CropMethod,
  firstStageOf,
  type Planting,
  type StageKey,
  type Variety,
} from '../types';

/** What is grown and how: the input to every date calculation. */
export interface CropChoice {
  crop: Crop;
  variety?: Variety | undefined;
  method: CropMethod;
}

/** The crop's method with this id, or its first method when a custom crop has since lost it. */
export function methodOf(crop: Crop, id: CropMethod['id']): CropMethod {
  const method = crop.methods.find((m) => m.id === id) ?? crop.methods[0];
  if (!method) throw new Error(`Crop "${crop.id}" has no methods`);
  return method;
}

type Growing = Pick<CropChoice, 'crop' | 'variety'>;

/**
 * How well a way of growing suits what is grown. `second-best` works, but is not what the variety is
 * grown for. While it is not known which variety it is, or which ways suit that one, a way is
 * `for-few` when most varieties are not for it, and any other is as good as the next.
 */
export type Suit = 'best' | 'second-best' | 'for-few' | 'unsuited';

export function suitOf({ crop, variety }: Growing, { id }: Pick<CropMethod, 'id'>): Suit {
  if (!variety?.methods) return isForFew(crop, id) ? 'for-few' : 'best';
  const own = variety.methods.find((method) => method.id === id);
  if (!own) return 'unsuited';
  return own.secondBest ? 'second-best' : 'best';
}

const isFromSeed = (id: CropMethod['id']) => firstStageOf[id] !== 'plantOut';

/**
 * Whether at most half of the varieties that are sold as seed are for this way of sowing it: peas in
 * autumn, or onions in late summer. Sets, cloves and plants are in the shops when they are to go in,
 * so those are of a kind that can.
 */
function isForFew({ varieties }: Crop, id: CropMethod['id']): boolean {
  if (!isFromSeed(id)) return false;
  const known = varieties.flatMap(({ methods }) =>
    methods?.some((way) => isFromSeed(way.id)) ? [methods] : [],
  );
  const suited = known.filter((ways) => ways.some((way) => way.id === id && !way.secondBest));
  return known.length > 0 && suited.length * 2 <= known.length;
}

const waysThatAre = ({ crop, variety }: Growing, ...suits: Suit[]) =>
  crop.methods.filter((method) => suits.includes(suitOf({ crop, variety }, method)));

/** The ways of growing that a variety is meant for, or else those that work, or else all. */
export function bestWays(growing: Growing): CropMethod[] {
  const best = waysThatAre(growing, 'best');
  return best.length > 0 ? best : suitedWays(growing);
}

/** The ways of growing that work for a variety, those that it is meant for first. */
export function suitedWays(growing: Growing): CropMethod[] {
  const ways = [...waysThatAre(growing, 'best'), ...waysThatAre(growing, 'second-best')];
  return ways.length > 0 ? ways : growing.crop.methods;
}

/** The other ways that can work, for when the best ones would come too late. */
export const otherWays = (growing: Growing): CropMethod[] =>
  waysThatAre(growing, 'second-best', 'for-few');

/**
 * The varieties to choose for this way of growing, when it is for the few: peas for autumn. Those
 * that are for little else come first. Empty when it suits as many as not, because then there is
 * nothing to look out for. A variety without ways of its own does not count, because nobody has said
 * whether this one suits it.
 */
export function varietiesFor(crop: Crop, method: CropMethod): Variety[] {
  const known = crop.varieties.filter((variety) => variety.methods);
  const suited = known.filter((variety) => suitOf({ crop, variety }, method) === 'best');
  if (suited.length * 2 > known.length) return [];
  const uses = (variety: Variety) => waysThatAre({ crop, variety }, 'best').length;
  return suited.sort((a, b) => uses(a) - uses(b));
}

type StartTimes = Pick<CropMethod, 'sowWeeks' | 'sowDates' | 'lastSowWeeks' | 'lastSowDate'>;

/** When the first stage works: the variety's own window and last day, or else the crop's. */
export function startTimes({ variety, method }: CropChoice): StartTimes {
  const own = variety?.methods?.find(({ id }) => id === method.id);
  return own?.sowWeeks || own?.sowDates ? own : method;
}

/** A crop with its variety's spacing, hardiness and height in place of its own. */
export function withVariety(crop: Crop, variety: Variety | undefined): Crop {
  return variety?.overrides ? { ...crop, ...variety.overrides } : crop;
}

export function firstStage(method: CropMethod): 'sowIndoors' | 'sowDirect' | 'plantOut' {
  return firstStageOf[method.id];
}

/** Sown in pots or a seedbed first, then moved to where it will crop. */
export function isTransplanted(method: CropMethod): boolean {
  const stage = firstStage(method);
  return (
    stage === 'sowIndoors' ||
    (stage === 'sowDirect' &&
      (method.weeksToTransplant !== undefined || method.plantOutWeeks !== undefined))
  );
}

const middle = ([a, b]: readonly [number, number]) => (a + b) / 2;

/** Weeks from sowing to planting out. */
export function weeksToTransplant(method: CropMethod): number {
  if (method.weeksToTransplant !== undefined) return method.weeksToTransplant;
  if (method.plantOutWeeks && method.sowWeeks) {
    return Math.max(3, middle(method.plantOutWeeks) - middle(method.sowWeeks));
  }
  return 5;
}

/** The age in days of a young plant of this crop, for plants that were bought or never logged. */
export function transplantAgeDays(crop: Crop): number {
  const raised = crop.methods.find((m) => firstStage(m) === 'sowIndoors');
  return Math.round((raised ? weeksToTransplant(raised) : 5) * 7);
}

/** RHS: two to three weeks for tender plants, and less for hardy ones. */
export function hardenOffDays({ crop, variety, method }: CropChoice): number {
  if (method.hardenOffDays !== undefined) return method.hardenOffDays;
  return { hardy: 7, 'half-hardy': 10, tender: 14 }[withVariety(crop, variety).hardiness];
}

const NOT_PRICKED_OUT = new Set(['allium', 'brassica', 'chenopod', 'cucurbit', 'legume']);

/**
 * Whether seedlings are moved to bigger pots on the way. Slow crops are; large seeds, and those
 * usually sown in modules, stay where they are until planting out.
 */
export function isPrickedOut({ crop, method }: CropChoice): boolean {
  return (
    firstStage(method) === 'sowIndoors' &&
    weeksToTransplant(method) >= 6 &&
    !NOT_PRICKED_OUT.has(crop.rotationGroup)
  );
}

/** Days to first harvest, by the harvest rule beside `CropSchema`. */
export function maturityDays({ crop, variety, method }: CropChoice): [number, number] {
  const own = variety?.daysToMaturity ?? crop.daysToMaturity;
  if (!method.daysToMaturity) return own;
  // A quick variety is as much quicker in a way of growing that has its own figure.
  const days = method.daysToMaturity.map((n, i) =>
    Math.max(LEAST_MATURITY_DAYS, n + (own[i] as number) - (crop.daysToMaturity[i] as number)),
  );
  return [Math.min(...days), Math.max(...days)];
}

/** Nothing is ready sooner than cress. */
const LEAST_MATURITY_DAYS = 7;

/**
 * The season that brings a crop to harvest whenever it was sown, or null when days count. A variety
 * has its own when it is grown in a way that it is meant for. In another it is no earlier than the
 * rest of its crop, such as garlic for autumn that is planted in spring.
 */
export function harvestSeason({ crop, variety, method }: CropChoice): [string, string] | null {
  const { harvestDates: usual } = method;
  const own = variety?.harvestDates;
  if (!usual || !own) return usual ?? null;
  const isSecondBest = suitOf({ crop, variety }, method) === 'second-best';
  return isSecondBest ? [laterInYear(own[0], usual[0]), laterInYear(own[1], usual[1])] : own;
}

/** Of two days of the year, given as MM-DD, the one that comes after the other within half a year. */
const laterInYear = (a: string, b: string): string =>
  (daysBetween(onYear(a, 2001), onYear(b, 2001)) + 365) % 365 < 183 ? b : a;

/** The yearly seasons of a perennial. */
export function perennialSeasons(crop: Crop, variety: Variety | undefined): [string, string][] {
  return variety?.harvestDates ? [variety.harvestDates] : (crop.perennial?.harvestWindows ?? []);
}

/** Stays in its bed year after year. */
export function isPerennial(crop: Crop): boolean {
  return crop.lifecycle === 'perennial' && crop.perennial !== undefined;
}

/** Sets, tubers, crowns and bare roots go in with nothing above ground. */
export function isPlantedDormant(id: CropMethod['id']): boolean {
  return ['sets', 'autumn-sets', 'tubers', 'crowns', 'bare-root'].includes(id);
}

const DUG_UP = new Set<Crop['glyph']>(['root', 'allium', 'leek', 'beet', 'potato']);

/** What is eaten comes out of the ground, whether all at once or a few at a time. */
export function isDugUp({ glyph, harvest }: Crop): boolean {
  return DUG_UP.has(glyph) && harvest.style !== 'cut-and-come-again';
}

/**
 * Harvesting takes the whole plant, so the last harvest also clears the ground. A perennial, such as
 * Jerusalem artichokes, comes up again from what is left there.
 */
export function isLifted(crop: Crop): boolean {
  if (isPerennial(crop)) return false;
  return isDugUp(crop) || (crop.glyph === 'salad' && crop.harvest.style === 'once');
}

/**
 * Leaves that are cut again and again, and that live for two years: chard, perpetual spinach and
 * parsley. What comes through the winter crops again in spring, until it runs to seed.
 */
export function cropsAgain(crop: Crop): boolean {
  return crop.lifecycle === 'biennial' && crop.harvest.style === 'cut-and-come-again';
}

/** All of it can be had at once when the space is wanted, rather than only as it ripens. */
export function canLiftAll(crop: Crop): boolean {
  return isDugUp(crop) || ['once', 'store', 'stand'].includes(crop.harvest.style);
}

export const STAGES: readonly StageKey[] = [
  'sowIndoors',
  'sowDirect',
  'prickOut',
  'hardenOff',
  'plantOut',
  'firstHarvest',
  'lastHarvest',
  'clear',
];

/** Where the planting's life starts: the first sowing or planting stage that it mentions. */
export function rootStage(
  stages: Planting['plan'] | Planting['actual'],
): 'sowIndoors' | 'sowDirect' | 'plantOut' | null {
  for (const stage of ['sowIndoors', 'sowDirect', 'plantOut'] as const) {
    if (stages[stage]) return stage;
  }
  return null;
}
