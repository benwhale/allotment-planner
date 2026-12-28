/** Between the grow list and the beds: what each knows about a crop when it goes to the other. */
import { area, centroid, localBedShape } from '@/domain/geometry';
import { isTooLate, itemFor, outlookFor, seasonFor, shareOfBed } from '@/domain/grow-list';
import { askFor, type HowMuch, isCounted } from '@/domain/grow-list/numbers';
import { hasTurnedRows, usualAmount } from '@/domain/grow-list/plots';
import { groundFor } from '@/domain/grow-list/wanted';
import {
  daysFor,
  firstStage,
  isWholeMonth,
  methodOf,
  nextPlan,
  withVariety,
} from '@/domain/schedule';
import { wayWith } from '@/domain/seeds';
import type { Bed, Crop, DateWindow, GrowItem, ISODate, Planting } from '@/domain/types';
import type { Growing, Grown } from './grown';
import { asMuchAs, daysApart, type Place, type Proposal, type Spot, usualRepeat } from './propose';
import type { Own } from './when';

// ── From the list to a bed ───────────────────────────────────────────────────

/** A crop on the grow list, as it goes into a bed. */
export function listedAs(
  item: Pick<GrowItem, 'start' | 'methodId' | 'seasonYear'> & HowMuch,
  { crop, variety }: Pick<Grown, 'crop' | 'variety'>,
  { frost, today, household }: Pick<Place, 'frost' | 'today'> & Pick<Growing, 'household'>,
): Own {
  const { start, methodId, seasonYear, succession } = item;
  const next = outlookFor({ crop, variety }, item, frost, today);
  return {
    // Not a time that has gone by. The best time can be in a season that is still far off.
    ...(start && !next.isPast ? { start } : { season: seasonYear }),
    ...(methodId && { method: methodOf(crop, methodId) }),
    amount: groundFor(crop, item, household),
    ...(succession && { repeat: usualRepeat(crop) }),
  };
}

/** The crop on the grow list that a plan comes down to, although it was not picked from there. */
export function listedFor(
  crop: Crop,
  {
    plan,
    methodId,
    varietyId,
    varietyName,
    seasonYear,
  }: Pick<Planting, 'plan' | 'methodId' | 'varietyId' | 'varietyName' | 'seasonYear'>,
  items: readonly GrowItem[],
  plantings: readonly Pick<Planting, 'growItemId'>[],
  today: ISODate,
): GrowItem | undefined {
  const start = plan[firstStage(methodOf(crop, methodId))];
  if (!start) return undefined;
  const wanted = {
    cropId: crop.id,
    varietyId,
    varietyName,
    seasonYear: seasonFor(crop, { plan, seasonYear }),
  };
  return itemFor({ ...wanted, start }, items, plantings, today);
}

/** The same for a proposal, which nobody has saved yet. */
export function listedWith(
  { crop, sowings, wish }: Pick<Proposal, 'crop' | 'sowings' | 'wish'>,
  { id, name }: VarietyChoice,
  items: readonly GrowItem[],
  plantings: readonly Pick<Planting, 'growItemId'>[],
  today: ISODate,
): GrowItem | undefined {
  const [first] = sowings;
  const row = first && { ...first, methodId: wish.method.id, varietyId: id, varietyName: name };
  return row && listedFor(crop, row, items, plantings, today);
}

// ── From a bed to the list ───────────────────────────────────────────────────

/** Which plants they are, and what they are started from. */
export interface VarietyChoice {
  id?: string | undefined;
  /** Always set with an id as well, in case the library loses the variety. */
  name?: string | undefined;
  /** The packet in the seed box. Null when it is from none of them, and absent if nobody said. */
  packetId?: string | null | undefined;
}

/** A form, as it was opened or as it is now. */
export interface Filled {
  own: Own;
  variety: VarietyChoice;
}

/** What somebody set on a form, in the words of the grow list. What they left alone is not in it. */
export interface Asked {
  start?: DateWindow | undefined;
  methodId?: GrowItem['methodId'];
  succession?: boolean | undefined;
  varietyId?: string | undefined;
  varietyName?: string | undefined;
  seedPacketId?: string | undefined;
}

/** What a form comes to, with what the app filled in. */
export type Planted = Pick<Planting, 'methodId'> & { crop: Crop; variety: VarietyChoice };

/**
 * What was changed on a form. Only that is written to the crop on the grow list, and to the repeat
 * sowings of a plan: the form shows one variety for all of them, and it is not always opened with
 * what the list says. A packet that the app took by itself is not in it.
 */
export function askedOn({ own, variety }: Filled, opened: Filled, planted: Planted): Asked {
  const { own: known } = opened;
  const isRenamed =
    variety.id !== opened.variety.id ||
    variety.name !== opened.variety.name ||
    (variety.packetId ?? null) !== (opened.variety.packetId ?? null);
  const isDatedAnew = known.kept !== undefined && own.kept === undefined;
  const isRetimed =
    own.start?.from !== known.start?.from || own.start?.to !== known.start?.to || isDatedAnew;
  // The way of growing goes with the dates of a plan. One that is picked after that counts, also
  // when it is the one from before: the app can have chosen that, and never told the list.
  const isWayAsked =
    own.method?.id !== known.method?.id || (isDatedAnew && own.method !== undefined);
  const isRepeated = own.repeat !== undefined;
  const seedPacketId = planted.variety.packetId ?? undefined;
  return {
    ...(isRenamed && {
      varietyId: planted.variety.id,
      varietyName: planted.variety.name,
      seedPacketId,
      ...wayWith(planted.crop, { methodId: planted.methodId, seedPacketId }),
    }),
    ...(isRetimed && { start: own.start }),
    ...(isWayAsked && { methodId: own.method?.id }),
    ...(isRepeated !== (known.repeat !== undefined) && { succession: isRepeated || undefined }),
  };
}

/**
 * What changes on the list when a crop is planned for another season than it says there. The time
 * that it was wanted at goes too, unless the plan is for that very time: leeks for August are a crop
 * for the year after once they are of a variety that stands into spring.
 */
export function seasonChange(
  { seasonYear: before, start }: Pick<GrowItem, 'seasonYear' | 'start'>,
  crop: Crop,
  planned: Pick<Planting, 'plan' | 'actual' | 'methodId' | 'seasonYear'>,
): { seasonYear?: number; start?: undefined } {
  const seasonYear = seasonFor(crop, planned);
  if (seasonYear === before) return {};
  const day = planned.plan[firstStage(methodOf(crop, planned.methodId))]?.from;
  const isThen = start && day && start.from <= day && day <= start.to;
  return { seasonYear, ...(!isThen && { start: undefined }) };
}

/**
 * What the grow list says about a crop that was planned straight into a bed, once it is taken out
 * of it: what was asked for there, as far as its dates and its space show that.
 */
export function wishOf(
  sowings: readonly Pick<Grown, 'row' | 'crop' | 'variety'>[],
  bed: Pick<Bed, 'shape'>,
  { frost, today, household }: Pick<Place, 'frost' | 'today'> & Pick<Growing, 'household'>,
): Pick<
  GrowItem,
  | 'seasonYear'
  | 'start'
  | 'methodId'
  | 'varietyId'
  | 'varietyName'
  | 'seedPacketId'
  | 'amount'
  | 'plants'
  | 'succession'
> {
  const [first] = sowings;
  if (!first) throw new RangeError('No planting to go by');
  const { row, crop, variety } = first;
  const { methodId, varietyId, varietyName, seedPacketId } = row;
  const isRepeated = sowings.length > 1;
  const method = methodOf(crop, methodId);
  const days = row.plan[firstStage(method)];
  const usual = days && nextPlan({ crop, variety, method }, frost, days.from)[firstStage(method)];
  const start = days && usual && askedIn(days, usual, isRepeated);
  const seasonYear = seasonFor(crop, row);
  const inWay = (way: Planting['methodId'] | undefined) =>
    outlookFor({ crop, variety }, { start, methodId: way, seasonYear }, frost, today);
  // The way of growing was a choice when another one suits the time and this one is still possible.
  const isChosen =
    inWay(undefined).method.id !== methodId && inWay(methodId).seasonYear === seasonYear;
  return {
    seasonYear,
    start,
    methodId: isChosen ? methodId : undefined,
    ...wayWith(crop, row),
    varietyId,
    varietyName,
    seedPacketId,
    succession: isRepeated || undefined,
    ...(isCounted(crop)
      ? row.plantCount && askFor(crop, row.plantCount, { succession: isRepeated }, household)
      : { amount: amountOf(crop, row, bed, sowings.length) }),
  };
}

/**
 * The month or the day that somebody asked for when these days were planned. Undefined when they
 * are those that the app chooses itself.
 */
function askedIn(
  { from, to }: DateWindow,
  usual: DateWindow,
  isRepeated: boolean,
): DateWindow | undefined {
  // Each of several sowings has a week, whatever was asked for.
  if (usual.from === from && (isRepeated || usual.to === to)) return undefined;
  if (isWholeMonth({ from, to })) return { from, to };
  const isDay = isRepeated || daysFor({ from, to: from }, from).to === to;
  return isDay ? { from, to: from } : undefined;
}

const AMOUNTS = ['some', 'little', 'lots'] as const;

/** How much of a crop a planting is, as the grow list says it. Undefined for the usual amount. */
function amountOf(
  crop: Crop,
  { region }: Pick<Spot, 'region'>,
  bed: Pick<Bed, 'shape'>,
  sowings: number,
): GrowItem['amount'] {
  const share = region ? area(region) / area(localBedShape(bed.shape)) : 1;
  // What the form fills in by itself is more than the list has in mind, and nobody asked for it.
  // It is rounded to whole rows.
  const filledIn = Math.min(usualAmount(crop).share, 1 / sowings);
  if (Math.abs(share - filledIn) < filledIn / 4) return undefined;
  const [nearest] = AMOUNTS.map((amount) => ({
    amount,
    off: Math.abs(shareOfBed(crop, { amount, succession: sowings > 1 }) - share),
  })).sort((a, b) => a.off - b.off);
  return nearest?.amount === 'some' ? undefined : nearest?.amount;
}

// ── From one plan to another ─────────────────────────────────────────────────

/**
 * A planting that is only planned, with its repeat sowings, for the bed that it is in (`from`) or
 * for another one. It keeps its dates, unless it is too late for them there, and as many plants.
 */
export function plannedAs(
  plantings: readonly Pick<Grown, 'row' | 'crop' | 'variety'>[],
  to: Pick<Bed, 'id'>,
  from: Pick<Bed, 'shape'> | undefined,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
): Own {
  const [first] = plantings;
  if (!first) return {};
  const { crop, variety } = first;
  const { methodId, layout, support, region } = first.row;
  const method = methodOf(crop, methodId);
  const spots = plantings.map(({ row }) => ({ region: row.region, plantCount: row.plantCount }));
  const isHere = plantings.every(({ row }) => row.bedId === to.id);
  const dates = plantings.map(({ row: { plan, pinned = [] } }) => ({ plan, pinned }));
  const isLate = dates[0] && isTooLate({ crop, variety, method }, dates[0], frost, today);
  const everyDays = daysApart(dates, method) ?? usualRepeat(crop).everyDays;
  return {
    // The best time for it is one in the season that it was planned for, if there still is any.
    season: seasonFor(crop, first.row),
    method,
    layout,
    support,
    isTurned: from !== undefined && hasTurnedRows(first.row, withVariety(crop, variety), from),
    amount: isHere ? { spots } : asMuchAs(first.row, from),
    ...(isHere && { ground: { region } }),
    // Should it need more ground or less, that is still at its own end of the bed.
    ...(isHere && region && { near: centroid(region) }),
    kept: isLate ? undefined : dates,
    ...(plantings.length > 1 && { repeat: { everyDays, times: plantings.length } }),
  };
}
