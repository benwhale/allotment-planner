/** What is asked of a bed, and how it would stand there: on ground of its own, or with others. */
import { laterOf } from '../dates';
import { contains, type Vec } from '../geometry';
import {
  type CropChoice,
  expectationOf,
  isInBed,
  methodOf,
  seasonYearOf,
  statusOf,
  withVariety,
} from '../schedule';
import { goWellTogether, type Standing, standing, unsaved } from '../sharing';
import { growTogether, spacingOf, usualLayout } from '../spacing';
import type { Bed, Crop, CropMethod, GrowItem, ISODate, Planting, Variety } from '../types';
import { followersOf, type Newcomer, type Shared, sharedWith } from './company';
import { type Asked, type Dates, isTooLate, outlookFor, seasonFor, shareOfBed } from './index';
import { type HowMuch, plantsEach } from './numbers';
import { type Amount, allot, hasTurnedRows, setOut, usualAmount } from './plots';
import { groundIn, type Place, planned, type Quantity, slotFor, spaceIn } from './slot';
import { daysApart, type Repeat, type Stand, standIn, usualRepeat } from './stand';

/** What is wanted: a crop, with what the grow list or its plan knows about it. */
export type Wanted = Pick<CropChoice, 'crop' | 'variety'> &
  Asked &
  Omit<Quantity, 'times'> & {
    /** The part of the free ground that it is to have, if nobody has said how many plants. */
    share?: number | undefined;
    /** Sow the same again later. Absent = once. */
    repeat?: Repeat | undefined;
    /** The plantings that it is by now, if it is a plan already. They make way for themselves. */
    own?: readonly Planting['id'][] | undefined;
    /** What has been done, for one that is growing already. Its dates stay, wherever it goes. */
    actual?: Planting['actual'] | undefined;
  };

/** So many plants in each sowing, or a part of the ground for a crop that nobody counts. */
export function groundFor(
  crop: Crop,
  asked: HowMuch,
  household: number | undefined,
): { plants: number } | { share: number } {
  const plants = plantsEach(crop, asked, household);
  return plants === null ? { share: shareOfBed(crop, asked) } : { plants };
}

/** What a crop on the grow list asks of a bed. */
export const wantedFor = (
  {
    start,
    methodId,
    seasonYear,
    ...asked
  }: Pick<GrowItem, 'start' | 'methodId' | 'seasonYear'> & HowMuch,
  { crop, variety }: Pick<CropChoice, 'crop' | 'variety'>,
  household: number | undefined,
): Wanted => ({
  crop,
  variety,
  start,
  methodId,
  seasonYear,
  ...groundFor(crop, asked, household),
  repeat: asked.succession ? usualRepeat(crop) : undefined,
});

/**
 * What a planting that is only planned asks of a bed, with its repeat sowings, the first of them
 * first. It keeps its dates until it is too late for them.
 */
export function wantedBy(
  plan: readonly [Planting, ...Planting[]],
  { crop, variety }: Pick<CropChoice, 'crop' | 'variety'>,
): Wanted {
  const [first] = plan;
  const { methodId, layout, support, plantCount, region, bedId } = first;
  const dates = plan.map(({ plan, pinned = [] }) => ({ plan, pinned }));
  const usual = usualRepeat(crop).everyDays;
  const everyDays = daysApart(dates, methodOf(crop, methodId)) ?? usual;
  return {
    crop,
    variety,
    methodId,
    seasonYear: seasonFor(crop, first),
    kept: dates,
    layout,
    support,
    plants: plantCount,
    // One that has all of its bed gets all that is free in another.
    fills: bedId !== null && region === undefined,
    repeat: plan.length > 1 ? { everyDays, times: plan.length } : undefined,
    own: plan.map(({ id }) => id),
  };
}

/** All plantings, and where to look up what they are. */
interface Lookup {
  plantings: readonly Planting[];
  crop: (id: string) => Crop | undefined;
  variety: (cropId: string, varietyId: string | undefined) => Variety | undefined;
}

/**
 * The same for one that goes to another bed, with the repeat sowings that nobody has made either. One
 * that has been started goes by itself.
 */
export function wantedToMove(
  planting: Planting,
  { plantings, crop: cropOf, variety: varietyOf }: Lookup,
  today: ISODate,
): Wanted | undefined {
  const { cropId, varietyId } = planting;
  const [crop, variety] = [cropOf(cropId), varietyOf(cropId, varietyId)];
  if (!crop) return undefined;
  const isToCome = (row: Planting) => statusOf(row, today, crop, variety) === 'planned';
  if (!isToCome(planting)) {
    return { ...wantedBy([planting], { crop, variety }), actual: planting.actual };
  }
  const [first = planting, ...later] = plantings
    .filter((row) => isSameSeries(row, planting) && isToCome(row))
    .sort((a, b) => (a.successionIndex ?? 0) - (b.successionIndex ?? 0));
  return wantedBy([first, ...later], { crop, variety });
}

/**
 * Whether it stands in the ground of its bed already, or something does that shares its ground and
 * so goes along. Another bed for it then puts right where it has been all the time, because its past
 * goes with it: rotation and water read that from its bed.
 */
export function standsInBed(
  planting: Planting,
  { plantings, crop: cropOf, variety: varietyOf }: Lookup,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
): boolean {
  if (!planting.bedId) return false;
  const [own, itsVariety] = [
    cropOf(planting.cropId),
    varietyOf(planting.cropId, planting.varietyId),
  ];
  // A plan moves by itself, whatever it was to grow among.
  if (!own || statusOf(planting, today, own, itsVariety) === 'planned') return false;
  return plantings.some((row) => {
    const crop = cropOf(row.cropId);
    if (!crop || (row.id !== planting.id && !growTogether(row, planting))) return false;
    const ctx = { crop, variety: varietyOf(row.cropId, row.varietyId), frost, today };
    const isOver = ['cleared', 'failed'].includes(statusOf(row, today, crop, ctx.variety));
    return !isOver && isInBed(expectationOf(row, ctx));
  });
}

type InSeries = Pick<Planting, 'id' | 'successionGroupId'>;

/** Whether two plantings are repeat sowings of the same crop, which move together, or are one. */
export const isSameSeries = (a: InSeries, b: InSeries): boolean =>
  a.id === b.id ||
  (a.successionGroupId !== undefined && a.successionGroupId === b.successionGroupId);

// ── In a bed ─────────────────────────────────────────────────────────────────

/** How something would stand in a bed, in the way of growing that goes with its time. */
export interface StandingIn extends Stand {
  choice: CropChoice;
  /** On a day that somebody chose. */
  isDated: boolean;
}

/**
 * How it would stand in a bed, on ground of its own. A place that somebody points at counts, as
 * long as there is any room there.
 */
export function aloneIn(wanted: Wanted, place: Place, at?: Vec): StandingIn {
  const { crop, variety, start, kept, repeat, plants, fills, layout, support } = wanted;
  const { bed, frost, today } = place;
  if (wanted.actual) return startedIn(wanted, wanted.actual, place);
  const next = outlookFor(wanted, wanted, frost, today);
  const choice: CropChoice = { crop, variety, method: next.method };
  // On a day that somebody chose, it does not wait for the ground.
  const isDated = !kept && start !== undefined && !next.isPast;
  const quantity = { plants, times: repeat?.times, fills, layout, support };
  const stand = standIn(choice, place, {
    dated: isDated ? planned(next.plan) : undefined,
    kept,
    repeat,
    from: next.start.from,
    season: next.seasonYear,
    at,
    spaceOf: (slot) => spaceIn(slot, choice, bed, quantity),
  });
  return { ...stand, choice, isDated };
}

/** How one that has been started would stand in another bed, from today or from when it goes out. */
function startedIn(wanted: Wanted, actual: Planting['actual'], place: Place): StandingIn {
  const { crop, variety, kept, plants, fills, layout, support } = wanted;
  const [usual] = crop.methods;
  const method = wanted.methodId ? methodOf(crop, wanted.methodId) : (usual as CropMethod);
  const choice: CropChoice = { crop, variety, method };
  const [dates = { plan: {}, pinned: [] }] = kept ?? [];
  const slot = slotFor(choice, { ...dates, actual }, place);
  const from = laterOf(slot.from, place.today);
  const whole = { ...slot, from, free: groundIn(place, from, slot.until) };
  const space = spaceIn(whole, choice, place.bed, { plants, fills, layout, support });
  return { whole, sowings: [whole], space, choice, isDated: false };
}

const hasRoom = ({ space, whole }: Stand): boolean => space === 'enough' && !whole.follows;

/** Free ground that is pointed at is meant, however small it is. */
const isMeant = ({ whole: { free, follows } }: Stand, at: Vec | undefined): boolean =>
  Boolean(at && free.largest && !follows && contains(free.largest, at));

/** Everything that decides who shares its ground with whom. */
export interface Around<T extends Standing = Standing> {
  /** The bed as it is for this crop: what is wanted there does not stand in its own way. */
  place: Place;
  bedId: Bed['id'];
  /** Everything on the plot. */
  all: readonly T[];
  /** The bed that a plan comes from. */
  from?: Pick<Bed, 'shape'> | undefined;
}

/** What stands for the id of a main crop that nobody has stored yet. */
export const NEW = 'new';

/**
 * With whom a crop that is new to a bed shares its ground there, unless the user says otherwise.
 * Undefined if it has ground of its own as it is `alone`, or nobody does well with it.
 */
export function sharedIn<T extends Standing>(
  wanted: Wanted,
  alone: StandingIn,
  { place, bedId, all, from }: Around<T>,
  at?: Vec,
): Shared<T> | undefined {
  const { crop, variety, methodId, kept, layout = usualLayout(crop), support } = wanted;
  const own = all.filter(({ planting }) => wanted.own?.includes(planting.id));
  const isHere = own.some(({ planting }) => planting.bedId === bedId);
  // A plan stays as it is in its own bed, and repeat sowings have a time and a place each.
  if (isHere || wanted.repeat || wanted.actual || hasRoom(alone) || isMeant(alone, at))
    return undefined;
  const here = all.filter(({ planting }) => planting.bedId === bedId && !isGoing(planting, own));
  if (!here.some(({ ctx }) => isPair(ctx.crop, crop))) return undefined;

  const { bed, frost, today } = place;
  const { choice, isDated } = alone;
  const [first] = own;
  // In a full bed it can be put off until the others are out.
  const { whole: usual } = aloneIn(wanted, { ...place, neighbours: [] });
  const inTime = (dates: Dates | undefined) =>
    dates && !isTooLate(choice, dates, frost, today) ? dates : undefined;
  const newcomer: Newcomer = {
    growing: { crop, variety },
    layout,
    createdAt: first?.planting.createdAt,
    frost,
    today,
    method: methodId || isDated ? choice.method : undefined,
    dates: isDated ? inTime(usual.dated) : undefined,
    planned: inTime(kept?.[0]),
    usual,
  };
  return sharedWith(newcomer, here, {
    bed,
    followers: followersOf(own, all),
    from,
    all,
    mainWith: (around) => {
      const ids = new Set(around.map(({ planting }) => planting.id));
      const neighbours = place.neighbours.filter(({ id }) => !ids.has(id));
      const stand = aloneIn(wanted, { ...place, neighbours }, at);
      if (!hasRoom(stand)) return undefined;
      const { dated, free } = stand.whole;
      const grown = withVariety(crop, variety);
      const setting = {
        spacing: spacingOf(grown, { support }),
        layout,
        // As the form and the sketch set it out, or it would be judged on other ground.
        isTurned: first && from && hasTurnedRows(first.planting, grown, from),
        amount: amountOf(wanted),
        near: at,
      };
      const [plot] = allot(free, 1, bed, setting).plots;
      if (!plot) return undefined;
      const row = unsaved({
        ...dated,
        id: first?.planting.id ?? NEW,
        plotId: '',
        bedId,
        cropId: crop.id,
        varietyId: variety?.id,
        methodId: stand.choice.method.id,
        layout,
        region: plot.region,
        seasonYear: seasonYearOf(dated.plan) ?? wanted.seasonYear,
        ...setOut(plot.fit),
      });
      return standing(row, { crop, variety, frost, today });
    },
  });
}

/** Whether two crops are known to do well together, whichever of them is the main crop. */
const isPair = (a: Crop, b: Crop): boolean =>
  goWellTogether(a.id, b.id) || goWellTogether(b.id, a.id);

/** Whether something is one of these, or is to grow among them, so that it goes where they go. */
export const isGoing = (row: Planting, own: readonly Pick<Standing, 'planting'>[]): boolean =>
  own.some(({ planting: { id } }) => row.id === id || row.hostId === id);

/** How much of a bed it is to have. */
const amountOf = ({ crop, plants, fills, share }: Wanted): Amount => {
  if (fills) return { share: 1, before: plants };
  if (plants) return { plants };
  return share === undefined ? usualAmount(crop) : { share };
};
