/**
 * Works out a whole new planting from a crop and a bed: how it is started, when, where in the bed
 * and how many. The user changes what they like, and the rest follows.
 */
import { addDays, daysBetween, yearOf } from '@/domain/dates';
import type { Vec } from '@/domain/geometry';
import { type Dates, isTooLate, outlookFor } from '@/domain/grow-list';
import { yieldOf } from '@/domain/grow-list/numbers';
import {
  type Amount,
  allot,
  asMuchAs,
  type Plot,
  type Spot,
  usualAmount,
} from '@/domain/grow-list/plots';
import {
  type Dated,
  type Follows,
  type Neighbour,
  type Period,
  type Place,
  planned,
  type Slot,
  type Space,
  spaceIn,
} from '@/domain/grow-list/slot';
import {
  isSpacedByWarmth,
  type Repeat,
  type Stand,
  standIn,
  usualRepeat,
} from '@/domain/grow-list/stand';
import {
  type CropChoice,
  daysFor,
  expectationOf,
  firstStage,
  isPerennial,
  isTransplanted,
  methodFor,
  mostSowings,
  nextStart,
  type Plan,
  planFrom,
  plantingAgeDays,
  resolveMethod,
  seasonAhead,
  seasonYearOf,
  suitedWays,
  suitOf,
  usualMethod,
  withVariety,
} from '@/domain/schedule';
import {
  type CompanyKept,
  companyFor,
  fitOf,
  groundAmong,
  guestsFor,
  helpersFor,
  hostIdOf,
  type Joining,
  methodAmong,
  type Upset,
  upsetBy,
  whenAmong,
} from '@/domain/sharing';
import {
  clashes,
  type Fit,
  type Layout,
  type Spacing,
  spacingOf,
  supportOf,
  usualLayout,
} from '@/domain/spacing';
import type {
  Bed,
  Crop,
  CropMethod,
  DateWindow,
  FrostDates,
  ISODate,
  Pin,
  Planting,
  Rect,
  Shape,
  Support,
  Variety,
} from '@/domain/types';

import type { Grown } from './grown';
import { type Among, joined } from './mix';

export { type Amount, asMuchAs, type Spot, usualAmount } from '@/domain/grow-list/plots';
export type { Follows, Neighbour, Place } from '@/domain/grow-list/slot';
export { daysApart, isSpacedByWarmth, LEAST_DAYS, usualRepeat } from '@/domain/grow-list/stand';

/** Something that has already been done. */
export interface Started {
  /** Only sown so far, or planted where it is to grow. */
  as: 'sown' | 'planted';
  date: ISODate;
  /** The date is only about right. */
  isRough?: boolean;
}

/** What the user can change about a proposal. */
export interface Wish {
  method: CropMethod;
  /** The user asked for this way of growing. Otherwise it goes by the time. */
  isMethodChosen?: boolean;
  layout: Layout;
  amount: Amount;
  /** What holds it up, if that is not the usual one for it. */
  support?: Support | undefined;
  /** Rows run the other way from what suits the ground best. */
  isTurned?: boolean;
  /**
   * A place in the bed, bed-local. What does not need all the free ground goes to the end of it that
   * is nearest to there, and to the first end when nobody has pointed at one. Free ground that is
   * pointed at is taken, however small it is.
   */
  near?: Vec | undefined;
  /** When to sow or plant it: a day, or all of a month. Absent = at the next chance. */
  start?: DateWindow | undefined;
  /** The growing season that it is wanted for. Absent = the first that there is a chance for. */
  season?: number | undefined;
  /** The next chance is one after this day, which follows from the season. */
  notBefore?: ISODate | undefined;
  /** It is growing already. */
  started?: Started | undefined;
  /** The dates that its sowings have, to stay as they are. They go before `start`. */
  kept?: readonly Dates[] | undefined;
  /** Sow the same again later. Absent = once. */
  repeat?: Repeat | undefined;
  /** It goes in among these, on the same ground. Then only the number of plants is left to choose. */
  among?: Among | undefined;
  /** The ground that it has in this bed so far, which it can keep if it goes in among others. */
  ground?: Pick<Planting, 'region'> | undefined;
  /** These are in the bed already, and grow among it from now on. So they are not in its way. */
  around?: readonly Grown[] | undefined;
  /** When it was planned, if it is among them already. */
  createdAt?: number | undefined;
}

/** One planting of the proposal, ready to be stored. */
export interface Sowing {
  plan: Plan;
  pinned: Pin[];
  actual: Planting['actual'];
  /** Bed-local. Absent = the whole bed. */
  region?: Shape | undefined;
  fit: Fit;
  /** Its time in the bed. */
  from: ISODate;
  until: ISODate | null;
  /** From the first picking to the last, or the next season of what is picked every year. */
  harvest: DateWindow | null;
  seasonYear: number;
}

export interface Proposal {
  crop: Crop;
  variety: Variety | undefined;
  wish: Wish;
  /** What holds it up: `none` for a crop that stands by itself, or that climbs another one. */
  support: Support;
  sowings: Sowing[];
  follows: Follows | null;
  /** Days that young plants wait in their pots for the ground. */
  holdDays: number;
  /** How much ground it has there, for what is asked of it. */
  space: Space;
  /** Crops that would still be on the same ground. */
  shares: Neighbour[];
  /** The largest piece of free ground, bed-local. Null when the bed is full all that time. */
  room: Rect | null;
  /** The most plants that there is room for in each sowing. */
  mostPlants: number;
  /** The same as one of those that it is to grow among. */
  guest?: Grown;
  /** What they do for each other, and what to look out for. */
  company?: CompanyKept<Grown> | undefined;
  /** What gets worse for the others that grow there. */
  upset?: readonly Upset<Grown>[];
}

type Growing = Pick<CropChoice, 'crop' | 'variety'>;

// ── What to start from ───────────────────────────────────────────────────────

/** The day from which the next chance counts. */
const soonestDay = (
  { notBefore }: Pick<Wish, 'notBefore'>,
  { today }: Pick<Place, 'today'>,
): ISODate => (notBefore && notBefore > today ? notBefore : today);

/** Everything filled in, for the time that the user gave: how it is started goes by that. */
export function usualWish(
  growing: Growing,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
  {
    start,
    started,
    season,
    method,
    among,
  }: Partial<Pick<Wish, 'start' | 'started' | 'season' | 'method' | 'among'>> = {},
): Wish {
  const layout = usualLayout(growing.crop);
  // Among others there is only as much room as they leave.
  const amount = among ? amountAmong(among, growing.crop) : usualAmount(growing.crop);
  if (started) return { method: startedMethod(growing, started, frost), layout, amount };
  if (start) return { method: methodFor(growing, daysFor(start, today), frost), layout, amount };
  if (among) {
    return { method: methodAmong(among, { growing, layout, frost, today }), layout, amount };
  }
  if (season === undefined) return { method: usualMethod(growing, frost, today), layout, amount };
  // As the grow list has it. Beans that are meant for autumn can be sown in spring to be in time.
  const next = outlookFor(growing, { methodId: method?.id, seasonYear: season }, frost, today);
  return { method: next.method, notBefore: next.start.from, layout, amount };
}

/** All that there is room for, or a few of what is there for the sake of the main crop. */
function amountAmong([{ crop, row }]: Among, guest: Crop): Amount {
  const partner = guestsFor(crop.id).find(({ cropId }) => cropId === guest.id);
  const plants = partner && helpersFor(partner, row.plantCount);
  return plants === undefined ? { share: 1 } : { plants };
}

// ── What is growing already ──────────────────────────────────────────────────

const isPlantable = (method: CropMethod): boolean =>
  isTransplanted(method) || firstStage(method) === 'plantOut';

/** How far a crop can have got when it is grown in this way: some are never moved. */
export const startsAs = (method: CropMethod): Started['as'][] => [
  ...(firstStage(method) === 'plantOut' ? [] : (['sown'] as const)),
  ...(isPlantable(method) ? (['planted'] as const) : []),
];

/** The stage that was the last to be done. */
export const startedStage = (method: CropMethod, as: Started['as']) =>
  as === 'planted' && isPlantable(method) ? 'plantOut' : firstStage(method);

/** A way of growing that is not for the variety has to fit the day this much better. */
const UNSUITED_DAYS = 30;

/**
 * The way of growing that fits what was done on a day: beans that were sown in November were not
 * sown in the way that is meant for spring. It is the one whose season that day was nearest to.
 */
export function startedMethod(
  { crop, variety }: Growing,
  { as, date }: Started,
  frost: FrostDates,
): CropMethod {
  return (waysFor({ crop, variety }, { as, date }, frost)[0]?.method ??
    crop.methods[0]) as CropMethod;
}

/** The ways of growing that it can have been, the likeliest first. */
function waysFor({ crop, variety }: Growing, { as, date }: Started, frost: FrostDates) {
  const fitting = crop.methods.filter((method) => startsAs(method).includes(as));
  const ways = (fitting.length > 0 ? fitting : crop.methods).map((method) => {
    const windows = [-1, 0, 1].flatMap((n) => {
      const season = resolveMethod({ crop, variety, method }, frost, yearOf(date) + n);
      return season[startedStage(method, as)] ?? [];
    });
    const daysOff = Math.min(...windows.map((w) => daysOutside(w, date)));
    const isSuited = suitOf({ crop, variety }, method) !== 'unsuited';
    return { method, daysOff: isSuited ? daysOff : daysOff + UNSUITED_DAYS };
  });
  // Seed is more likely to be in this bed already than in pots that will go there.
  const isAway = (method: CropMethod) => as === 'sown' && isTransplanted(method);
  return ways.sort(
    (a, b) => a.daysOff - b.daysOff || Number(isAway(a.method)) - Number(isAway(b.method)),
  );
}

/**
 * What was started today. In season that is what the list of crops says to do now, and at another
 * time whichever it is nearer to the time for: sowing or planting out.
 */
export function startedToday(
  growing: Growing,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
): Started {
  const { method, isOpen } = nextStart(growing, frost, today);
  if (isOpen) return { as: firstStage(method) === 'plantOut' ? 'planted' : 'sown', date: today };
  const daysOff = (as: Started['as']) =>
    growing.crop.methods.some((method) => startsAs(method).includes(as))
      ? (waysFor(growing, { as, date: today }, frost)[0]?.daysOff ?? Infinity)
      : Infinity;
  return { as: daysOff('planted') < daysOff('sown') ? 'planted' : 'sown', date: today };
}

const daysOutside = ({ from, to }: DateWindow, date: ISODate): number =>
  Math.max(0, daysBetween(date, from), daysBetween(to, date));

/** Few plants that come back every year have to be older than this before they are picked. */
const YEARS_BACK = 6;

/**
 * When a crop that is growing now was probably planted, or else sown: in the middle of the last
 * season for that, if it would still be there. What comes back every year is old enough to pick.
 */
export function guessStarted(
  { crop, variety }: Growing,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
  only?: Started['as'],
): Started {
  const isLikely = ({ plan: { plantOut, firstHarvest, clear }, actual }: Dated) => {
    if (isPerennial(crop)) return Boolean(firstHarvest && firstHarvest.from <= today);
    const leaves = plantOut && !actual.plantOut ? plantOut : clear;
    return !leaves || leaves.to >= today;
  };
  const guessesFor = (as: Started['as'], method: CropMethod) =>
    Array.from({ length: isPerennial(crop) ? YEARS_BACK : 2 }, (_, n) => {
      const choice: CropChoice = { crop, variety, method };
      const when = resolveMethod(choice, frost, yearOf(today) - n)[startedStage(method, as)];
      if (!when || when.from > today) return [];
      const started: Started = { as, date: earlier(midpoint(when), today) };
      return [{ started, fits: isLikely(alreadyStarted(choice, started, frost)) }];
    }).flat();
  // In its bed by now, and otherwise still in the pots that it was sown in. A way of growing that
  // suits the variety is likelier than one that does not.
  const methods = [...new Set([...suitedWays({ crop, variety }), ...crop.methods])];
  const ways = methods.flatMap((method) => startsAs(method).map((as) => ({ as, method })));
  const isThere = ({ as, method }: (typeof ways)[number]) => as === startsAs(method).at(-1);
  const guesses = [...ways.filter(isThere), ...ways.filter((way) => !isThere(way))]
    .filter(({ as }) => !only || as === only)
    .flatMap(({ as, method }) => guessesFor(as, method));
  const best = guesses.find((g) => g.fits) ?? guesses[0];
  return best?.started ?? { as: only ?? 'planted', date: today };
}

const earlier = (a: ISODate, b: ISODate): ISODate => (a < b ? a : b);

const midpoint = ({ from, to }: DateWindow): ISODate =>
  addDays(from, Math.floor(daysBetween(from, to) / 2));

// ── The proposal ─────────────────────────────────────────────────────────────

/** Everything there is to go on. */
interface Brief {
  choice: CropChoice;
  spacing: Spacing;
  wish: Wish;
  place: Place;
}

export function propose({ crop, variety }: Growing, wish: Wish, there: Place): Proposal {
  const choice: CropChoice = { crop, variety, method: wish.method };
  const itself = withVariety(crop, variety);
  const spacing = spacingOf(itself, wish);
  const place = without(there, wish.around);
  const brief: Brief = { choice, spacing, wish, place };
  const { whole, sowings: slots, space } = stand(brief);
  const { among } = wish;
  const guest = among && guestIn(whole, among, brief);
  const { plots, mostPlants } =
    guest && among
      ? amongThem(guest, among, brief)
      : allot(whole.free, slots.length, place.bed, { ...wish, spacing });
  const sowings = slots.map(({ dated: d, from, until }, i): Sowing => {
    const { region, fit } = plots[i] as Plot;
    const seasonYear = seasonYearOf(d.plan) ?? yearOf(from);
    return { ...d, region, fit, from, until, harvest: harvestOf(d, brief), seasonYear };
  });
  const others = sowings.flatMap((s) => sharing(s, whole.neighbours, brief).map((n) => n.id));
  // Where somebody drew it or it stands already, it is there whether there is room or not.
  const isPlaced = Boolean(guest) || 'region' in wish.amount || 'spots' in wish.amount;
  const company = guest && among && companyFor(guest, among);
  return {
    crop,
    variety,
    wish,
    support: supportOf(wish, itself, company?.way === 'climbs'),
    sowings,
    follows: whole.follows,
    holdDays: whole.holdDays,
    space: isPlaced ? (others.length > 0 ? 'none' : 'enough') : space,
    shares: place.neighbours.filter((n) => others.includes(n.id)),
    room: whole.free.largest,
    mostPlants,
    ...(guest &&
      among && {
        guest,
        company,
        upset: upsetBy(guest, among, place.bed),
      }),
  };
}

/** The bed as a crop finds it that these are to grow among. */
export function without(place: Place, some: Wish['around']): Place {
  if (!some) return place;
  const ids = new Set(some.map(({ row }) => row.id));
  return { ...place, neighbours: place.neighbours.filter(({ id }) => !ids.has(id)) };
}

/** Plants in all. */
export const plantsIn = ({ sowings }: Pick<Proposal, 'sowings'>): number =>
  sowings.reduce((sum, { fit }) => sum + fit.count, 0);

/** All the sowings that the season has time for, the first included. There is always that one. */
export function allSowings(
  { crop, variety, wish, sowings }: Proposal,
  { frost, warmth }: Pick<Place, 'frost' | 'warmth'>,
): Pick<Sowing, 'plan'>[] {
  const last = sowings.at(-1);
  const from = last?.plan[firstStage(wish.method)]?.from;
  if (!last || !from) return sowings.slice(0, 1);
  const { everyDays } = wish.repeat ?? usualRepeat(crop);
  const choice = { crop, variety, method: wish.method };
  // Sowings that are so many days apart stay so until somebody changes that.
  const goesByDays = sowings.length > 1 && !isSpacedByWarmth(sowings);
  const [, ...more] = mostSowings(choice, frost, from, everyDays, {
    warmth: goesByDays ? null : warmth,
    first: last,
    already: sowings.length - 1,
  });
  return [...sowings, ...more];
}

/** A month in which the last sowing would be picked, and how many sowings it takes. */
export interface PickingEnd {
  /** The first day of the month. */
  month: ISODate;
  times: number;
}

/** Until when repeat sowings can go on being picked: for each month, as many of them as reach it. */
export function pickingEnds(all: readonly Pick<Sowing, 'plan'>[]): PickingEnd[] {
  const ends = new Map<ISODate, number>();
  all.forEach(({ plan: { firstHarvest, lastHarvest = firstHarvest } }, i) => {
    if (lastHarvest && i > 0) ends.set(`${midpoint(lastHarvest).slice(0, 7)}-01`, i + 1);
  });
  return [...ends].map(([month, times]) => ({ month, times }));
}

/**
 * How many plants each sowing needs for so many a week, and the other way round. Null for a crop of
 * which one plant gives more than one, or less, and when a sowing has to last for less than a week.
 */
export function weeklyOf({ id }: Pick<Crop, 'id'>, { everyDays }: Repeat) {
  const { amount, unit } = yieldOf({ id }, 1) ?? {};
  if (amount !== 1 || !unit || everyDays < 7) return null;
  return {
    unit,
    from: (plants: number) => Math.floor((plants * 7) / everyDays),
    plants: (aWeek: number) => Math.ceil((aWeek * everyDays) / 7),
  };
}

// ── When ─────────────────────────────────────────────────────────────────────

const oneDay = (date: ISODate) => ({ from: date, to: date });

/** The dates to go by, and the ground that is free then. */
function stand(brief: Brief): Stand {
  const { choice, wish, place } = brief;
  const { start, started, kept, repeat, season, near, among } = wish;
  const { frost, today } = place;
  const isKept = kept?.[0] !== undefined && !isTooLate(choice, kept[0], frost, today);
  const inTime = () => {
    if (!among || isKept) return undefined;
    const { plan, pinned } = whenAmong(among, joiningFor(brief), choice.method);
    return planned(plan, pinned);
  };
  const dated = started
    ? alreadyStarted(choice, started, frost)
    : start && !isKept
      ? planned(planFrom(choice, daysFor(start, today), frost))
      : inTime();
  return standIn(choice, place, {
    dated,
    kept: dated ? [] : kept,
    repeat,
    from: soonestDay(wish, place),
    season,
    at: near,
    spaceOf: (slot) => spaceFor(slot, brief),
  });
}

const asked = (dated: Dated, { choice, place }: Brief) => {
  const { crop, variety, method } = choice;
  const { frost, today } = place;
  return [
    { ...dated, methodId: method.id },
    { crop, variety, frost, today },
  ] as const;
};

function harvestOf(dated: Dated, brief: Brief): DateWindow | null {
  const { firstHarvest: first, lastHarvest: last = first } = dated.plan;
  if (!first || !last) return null;
  const [planting, ctx] = asked(dated, brief);
  return seasonAhead(expectationOf(planting, ctx), ctx) ?? { from: first.from, to: last.to };
}

/** What has been done so far, with the dates that follow from it. */
function alreadyStarted(choice: CropChoice, { as, date }: Started, frost: FrostDates): Dated {
  const stage = startedStage(choice.method, as);
  const actual = { [stage]: date };
  if (stage !== 'plantOut' || !isTransplanted(choice.method)) {
    return { plan: planFrom(choice, oneDay(date), frost), pinned: [], actual };
  }
  // Nobody knows when bought or forgotten plants were sown, so they were of the usual age.
  const sown = addDays(date, -plantingAgeDays(choice.method));
  return { plan: planFrom(choice, oneDay(sown), frost, oneDay(date)), pinned: [], actual };
}

// ── Where ────────────────────────────────────────────────────────────────────

/** How much ground there is for what the user wants, all the time that the crop is there. */
function spaceFor(slot: Slot, brief: Brief): Space {
  const { choice, wish, place } = brief;
  const { amount, layout, support, repeat, among } = wish;
  const drawn = 'region' in amount ? [amount] : 'spots' in amount ? amount.spots : undefined;
  const spots = among ? [{ region: groundAmong(among, joiningFor(brief)) }] : drawn;
  if (spots) {
    const isTaken = ({ region }: Pick<Spot, 'region'>) =>
      sharing({ ...slot, region }, slot.neighbours, brief).length > 0;
    return spots.some(isTaken) ? 'none' : 'enough';
  }
  const plants = 'plants' in amount ? amount.plants : 'share' in amount ? amount.before : undefined;
  const quantity = { plants, times: repeat?.times, fills: 'share' in amount, layout, support };
  return spaceIn(slot, choice, place.bed, quantity);
}

/** Neighbours on the same ground at the same time, but for those that it is to grow among. */
function sharing(
  { region, from, until }: Period & Pick<Sowing, 'region'>,
  neighbours: readonly Neighbour[],
  { wish: { among }, place: { bed } }: Pick<Brief, 'wish' | 'place'>,
): Neighbour[] {
  const hostId = among && hostIdOf(among);
  const found = clashes(bed, neighbours, { id: '', hostId, region, from, until });
  return neighbours.filter((n) => found.some(({ id }) => id === n.id));
}

const joiningFor = ({
  choice,
  wish: { layout, support, createdAt, ground },
  place: { frost, today },
}: Brief): Joining => ({ growing: choice, createdAt, layout, support, ground, frost, today });

/** The crop as one of those that it goes in among, with the number of plants that was asked for. */
function guestIn({ dated }: Slot, among: Among, brief: Brief): Grown {
  const { choice, wish, place } = brief;
  const { amount } = wish;
  const some = (plantCount?: number) =>
    joined(among, joiningFor(brief), choice.method.id, { ...dated, plantCount });
  if ('spots' in amount) return some(amount.spots[0]?.plantCount);
  if ('region' in amount || ('share' in amount && amount.share >= 1)) return some();
  const { capacity } = fitOf(some(), place.bed, among);
  const wanted =
    'plants' in amount ? Math.min(amount.plants, capacity) : Math.round(capacity * amount.share);
  return some(Math.max(1, wanted));
}

/** The ground of the main crop, with its plants round those that are there. */
function amongThem(
  guest: Grown,
  among: Among,
  { place }: Brief,
): { plots: Plot[]; mostPlants: number } {
  const fit = fitOf(guest, place.bed, among);
  return { plots: [{ region: guest.row.region, fit }], mostPlants: fit.capacity };
}

/**
 * What changes on the form when another support is picked. A plan keeps its number of plants, and has
 * as much ground as they need in the new way. Among another crop it has no ground of its own, also
 * where that one has all of the bed, so there only its number counts.
 */
export function heldUpBy(
  support: Support | undefined,
  { wish: { amount }, company }: Pick<Proposal, 'wish' | 'company'>,
  bed: Pick<Bed, 'shape'>,
): Pick<Wish, 'support'> & Partial<Pick<Wish, 'amount' | 'isTurned'>> {
  const [spot] = 'spots' in amount ? amount.spots : [];
  if (!spot) return { support };
  return { support, amount: asMuchAs(spot, company ? undefined : bed), isTurned: false };
}
