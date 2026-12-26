/** How far along a planting is: from its own dates, what was picked, and what somebody saw of it. */
import type { PartOfSeason } from '../../data/tables/dry-spells';
import { addDays, daysBetween, onYear, yearOf } from '../dates';
import { firstSeen } from '../forecast/sightings';
import {
  type Expectation,
  expectationOf,
  firstStage,
  frostUnderCover,
  methodOf,
  perennialSeasons,
  planFrom,
  startWindow,
  withHarvests,
} from '../schedule';
import { frostOr } from '../schedule/resolve';
import type {
  Cover,
  Crop,
  DateWindow,
  Harvest,
  ISODate,
  MilestoneKey,
  Observation,
  Planting,
  Variety,
} from '../types';

/** What tells how far along a crop is, besides its own dates. */
export interface Standing {
  /** A crop lasts longer under cover. */
  cover?: Cover | undefined;
  /** One that is still being picked is not over. */
  harvests?: readonly Pick<Harvest, 'plantingId' | 'date'>[] | undefined;
  /** What somebody saw of it counts for more than when that was to be expected. */
  observations?: readonly Observation[] | undefined;
}

export const varietyOf = ({ varietyId }: Planting, crop: Crop): Variety | undefined =>
  crop.varieties.find(({ id }) => id === varietyId);

const frostFor = (today: ISODate, { cover = 'open' }: Standing) =>
  frostUnderCover(frostOr(undefined, today), cover);

/** When each of its stages is to be expected. */
export function expectedOf(
  planting: Planting,
  crop: Crop,
  today: ISODate,
  standing: Standing,
): Expectation {
  const { harvests = [] } = standing;
  const variety = varietyOf(planting, crop);
  const ctx = { crop, variety, frost: frostFor(today, standing), today };
  return expectationOf(withHarvests(planting, harvests), ctx);
}

/** One season in which it is picked. */
interface Picking {
  begins: DateWindow;
  /** The first day on which there is nothing left to pick. */
  over: ISODate;
}

function pickingsOf(planting: Planting, crop: Crop, today: ISODate, standing: Standing): Picking[] {
  const year = yearOf(today);
  const variety = varietyOf(planting, crop);
  if (crop.lifecycle === 'perennial') {
    // Every year anew, until it has been picked.
    const { lastHarvest } = planting.actual;
    return perennialSeasons(crop, variety).flatMap(([from, to]) =>
      [year - 1, year, year + 1].map((y) => {
        const first = onYear(from, y);
        const over = addDays(onYear(to, from <= to ? y : y + 1), 1);
        const isPicked = lastHarvest && yearOf(lastHarvest) === y && lastHarvest < over;
        return { begins: { from: first, to: first }, over: isPicked ? lastHarvest : over };
      }),
    );
  }
  const { get } = expectedOf(planting, crop, today, standing);
  const picking = (begins?: DateWindow, ends = begins): Picking[] =>
    begins && ends ? [{ begins, over: addDays(ends.to, 1) }] : [];
  const own = picking(get('firstHarvest')?.expected, get('lastHarvest')?.expected);
  if (own.length > 0) return own;
  // Nobody said when it went in, so it is taken to be like those that went in at the usual time.
  const choice = { crop, variety, method: methodOf(crop, planting.methodId) };
  const frost = frostFor(today, standing);
  return [year - 1, year].flatMap((y) => {
    const { firstHarvest, lastHarvest } = planFrom(choice, startWindow(choice, frost, y), frost);
    return picking(firstHarvest, lastHarvest);
  });
}

/** A sighting further than this from the picking belongs to that of another year. */
const HALF_YEAR_DAYS = 183;

/** Tells of any day whether it falls in a part of the planting's season. */
export function seasonPart(
  { from, leadDays = 0, until }: PartOfSeason,
  planting: Planting,
  crop: Crop,
  today: ISODate,
  standing: Standing,
): (date: ISODate) => boolean {
  const seen = (standing.observations ?? []).filter((o) => o.plantingId === planting.id);
  const ahead = (key: MilestoneKey) =>
    crop.milestones?.find((m) => m.key === key)?.daysToFirstHarvest ?? [0, 0];
  const spans = pickingsOf(planting, crop, today, standing).map(({ begins, over }) => {
    const sight = (key: MilestoneKey) =>
      firstSeen(
        seen.filter(({ date }) => Math.abs(daysBetween(date, begins.from)) < HALF_YEAR_DAYS),
        key,
      );
    const start = from && (sight(from) ?? addDays(begins.from, -ahead(from)[1]));
    const end = until && (sight(until) ?? addDays(begins.to, -ahead(until)[0]));
    return { from: start && addDays(start, -leadDays), over: end && end < over ? end : over };
  });
  return (date) => spans.some((span) => (!span.from || date >= span.from) && date < span.over);
}

/** Days from sowing until the last of its seed is up. 0 for what did not come from seed there. */
export function daysToShow(
  { id, methodId, actual }: Planting,
  crop: Crop | undefined,
  { observations = [] }: Standing,
): number {
  if (!crop || !actual.sowDirect || actual.plantOut) return 0;
  const seen = firstSeen(
    observations.filter(({ plantingId }) => plantingId === id),
    'germinated',
  );
  if (seen) return Math.max(0, daysBetween(actual.sowDirect, seen));
  const ways = crop.methods.filter((method) => firstStage(method) === 'sowDirect');
  const way = ways.find((method) => method.id === methodId) ?? ways[0];
  return way?.germinationDays?.[1] ?? 0;
}
