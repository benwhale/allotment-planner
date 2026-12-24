/** Between the grow list and the beds: what each knows about a crop when it goes to the other. */
import { daysBetween } from '@/domain/dates';
import { area, localBedShape } from '@/domain/geometry';
import { itemFor, outlookFor, seasonFor, shareOfBed } from '@/domain/grow-list';
import {
  daysFor,
  firstStage,
  isWholeMonth,
  methodOf,
  nextPlan,
  withVariety,
} from '@/domain/schedule';
import { fitPlants, spacingOf } from '@/domain/spacing';
import type { Bed, Crop, DateWindow, GrowItem, ISODate, Planting } from '@/domain/types';
import type { Grown } from './grown';
import { asMuchAs, type Place, type Spot, usualRepeat } from './propose';
import type { Own } from './when';

/** A crop on the grow list, as it goes into a bed. */
export function listedAs(
  item: Pick<GrowItem, 'start' | 'methodId' | 'seasonYear' | 'amount' | 'succession'>,
  { crop, variety }: Pick<Grown, 'crop' | 'variety'>,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
): Own {
  const { start, methodId, amount, succession } = item;
  const next = outlookFor({ crop, variety }, item, frost, today);
  return {
    // Not a time that has gone by. The best time can be in a season that is still far off.
    ...(start && !next.isPast ? { start } : { notBefore: next.start.from }),
    ...(methodId && { method: methodOf(crop, methodId) }),
    amount: { share: shareOfBed(crop, amount) },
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
    seasonYear,
  }: Pick<Planting, 'plan' | 'methodId' | 'varietyId' | 'seasonYear'>,
  items: readonly GrowItem[],
  plantings: readonly Pick<Planting, 'growItemId'>[],
  today: ISODate,
): GrowItem | undefined {
  const start = plan[firstStage(methodOf(crop, methodId))];
  if (!start) return undefined;
  const wanted = { cropId: crop.id, varietyId, seasonYear: seasonFor(crop, { plan, seasonYear }) };
  return itemFor({ ...wanted, start }, items, plantings, today);
}

/**
 * What the grow list says about a crop that was planned straight into a bed, once it is taken out
 * of it: what was asked for there, as far as its dates and its space show that.
 */
export function wishOf(
  sowings: readonly Pick<Grown, 'row' | 'crop' | 'variety'>[],
  bed: Pick<Bed, 'shape'>,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
): Pick<
  GrowItem,
  'seasonYear' | 'start' | 'methodId' | 'varietyId' | 'varietyName' | 'amount' | 'succession'
> {
  const [first] = sowings;
  if (!first) throw new RangeError('No planting to go by');
  const { row, crop, variety } = first;
  const { methodId, varietyId, varietyName } = row;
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
    varietyId,
    varietyName,
    amount: amountOf(crop, row, bed),
    succession: isRepeated || undefined,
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
): GrowItem['amount'] {
  const share = region ? area(region) / area(localBedShape(bed.shape)) : 1;
  const [nearest] = AMOUNTS.map((amount) => ({
    amount,
    off: Math.abs(shareOfBed(crop, amount) - share),
  })).sort((a, b) => a.off - b.off);
  return nearest?.amount === 'some' ? undefined : nearest?.amount;
}

/** Closer together than this, sowings cannot be asked for. */
const LEAST_DAYS = 3;

/**
 * A planting that is only planned, with its repeat sowings, for the bed that it is in (`from`) or
 * for another one. It keeps its dates, unless it is too late for them, and as many plants.
 */
export function plannedAs(
  plantings: readonly Pick<Grown, 'row' | 'crop' | 'variety' | 'expectation'>[],
  to: Pick<Bed, 'id'>,
  from: Pick<Bed, 'shape'> | undefined,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
): Own {
  const [first] = plantings;
  if (!first) return {};
  const { crop, variety, expectation } = first;
  const { methodId, layout, region, rowDirectionDeg } = first.row;
  const method = methodOf(crop, methodId);
  const spots = plantings.map(({ row }) => ({ region: row.region, plantCount: row.plantCount }));
  const isHere = plantings.every(({ row }) => row.bedId === to.id);
  const starts = plantings.flatMap(({ row }) => row.plan[firstStage(method)]?.from ?? []);
  const [start = '', last = start] = [starts[0], starts.at(-1)];
  const everyDays = Math.round(daysBetween(start, last) / (plantings.length - 1));
  const spacing = spacingOf(withVariety(crop, variety), first.row);
  const usual = from && fitPlants(region ?? localBedShape(from.shape), spacing, layout);
  // The best time for it is one in the season that it was planned for, if there still is any.
  const best = outlookFor(first, { seasonYear: seasonFor(crop, first.row) }, frost, today);
  return {
    notBefore: best.start.from,
    method,
    layout,
    isTurned:
      usual !== undefined &&
      rowDirectionDeg !== undefined &&
      rowDirectionDeg !== usual.rowDirectionDeg,
    amount: isHere ? { spots } : asMuchAs(first.row, from),
    kept: expectation.lapsed
      ? undefined
      : plantings.map(({ row: { plan, pinned = [] } }) => ({ plan, pinned })),
    ...(plantings.length > 1 && {
      repeat: { everyDays: Math.max(LEAST_DAYS, everyDays), times: plantings.length },
    }),
  };
}
