/** How far along a planting is: from its own dates, what was picked, and what somebody saw of it. */
import type { PartOfSeason } from '../../data/tables/dry-spells';
import { addDays, daysBetween, onYear, yearOf } from '../dates';
import { STILL_CROPPING_DAYS } from '../forecast/ending';
import { earlier, later, midday, onDay } from '../forecast/estimate';
import { dueAfterLooking, firstSeen } from '../forecast/sightings';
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
  /** The first day on which nothing is likely to be left to pick, and the first on which that is sure. */
  over: DateWindow;
  /** The first day on which some of it was picked. */
  picked?: ISODate | undefined;
}

/** What was seen or picked further than this from the beginning of a season belongs to another year. */
const HALF_YEAR_DAYS = 183;
const isOf = ({ from }: DateWindow, date: ISODate): boolean =>
  Math.abs(daysBetween(date, from)) < HALF_YEAR_DAYS;

/**
 * The seasons in which it is picked, going by the usual dates. What was picked says where in that
 * time the crop is, but a few early ones are no sign that the rest will be over sooner. Only the
 * last of it is.
 */
function pickingsOf(planting: Planting, crop: Crop, today: ISODate, standing: Standing): Picking[] {
  const { harvests = [] } = standing;
  const { firstHarvest, ...actual } = planting.actual;
  const logged = harvests.filter((h) => h.plantingId === planting.id).map(({ date }) => date);
  const picked = [...logged, ...(firstHarvest ? [firstHarvest] : [])].sort();
  const goesOnDays = Math.max(STILL_CROPPING_DAYS, crop.harvest.pickEveryDays ?? 0);

  /** `ends`: the days on which the last of it can be picked. `likely`: the last of them, or sooner. */
  const season = (begins: DateWindow, ends: DateWindow, likely = ends.to): Picking => {
    const mine = picked.filter((date) => isOf(begins, date));
    const last = mine.at(-1);
    // What was picked in the past week is still there, whatever was expected of it.
    const soonest = last ? later(likely, addDays(last, goesOnDays)) : likely;
    return {
      begins,
      over: { from: addDays(soonest, 1), to: addDays(later(soonest, ends.to), 1) },
      picked: mine[0],
    };
  };

  const year = yearOf(today);
  const variety = varietyOf(planting, crop);
  if (crop.lifecycle === 'perennial') {
    // Every year anew, until it has been picked.
    const { lastHarvest } = actual;
    return perennialSeasons(crop, variety).flatMap(([from, to]) =>
      [year - 1, year, year + 1].map((y) => {
        const begins = onDay(onYear(from, y));
        const end = onYear(to, from <= to ? y : y + 1);
        const isPicked = lastHarvest && yearOf(lastHarvest) === y && lastHarvest <= end;
        return isPicked ? { begins, over: onDay(lastHarvest) } : season(begins, onDay(end));
      }),
    );
  }

  const unpicked = firstHarvest ? { ...planting, actual } : planting;
  const usual = expectedOf(unpicked, crop, today, { ...standing, harvests: [] });
  const begins = usual.get('firstHarvest')?.expected;
  if (begins) {
    const ends = usual.get('lastHarvest')?.expected ?? begins;
    if (picked.length === 0) return [season(begins, ends)];
    const last = expectedOf(planting, crop, today, standing).get('lastHarvest')?.expected;
    return [season(begins, ends, last && later(last.to, ends.from))];
  }
  // Nobody said when it went in, so it is taken to be like those that went in at the usual time.
  // Half of them are over by the middle of the days on which that can be.
  const choice = { crop, variety, method: methodOf(crop, planting.methodId) };
  const frost = frostFor(today, standing);
  return [year - 1, year].flatMap((y) => {
    const { firstHarvest, lastHarvest } = planFrom(choice, startWindow(choice, frost, y), frost);
    const ends = lastHarvest ?? firstHarvest;
    return firstHarvest && ends ? [season(firstHarvest, ends, midday(ends))] : [];
  });
}

/** `maybe`: that part of its season is likely to be over, but nobody has said so. */
export type InPart = 'yes' | 'maybe' | 'no';

/** Tells of any day whether it falls in a part of the planting's season. */
export function seasonPart(
  { from, leadDays = 0, until }: PartOfSeason,
  planting: Planting,
  crop: Crop,
  today: ISODate,
  standing: Standing,
): (date: ISODate) => InPart {
  const seen = (standing.observations ?? []).filter((o) => o.plantingId === planting.id);
  const spans = pickingsOf(planting, crop, today, standing).map(({ begins, over, picked }) => {
    const looks = seen.filter(({ date }) => isOf(begins, date));
    const dueAt = (key: MilestoneKey): DateWindow => {
      const on = firstSeen(looks, key);
      if (on) return onDay(on);
      const milestone = crop.milestones?.find((m) => m.key === key);
      const [least, most] = milestone?.daysToFirstHarvest ?? [0, 0];
      const due = { from: addDays(begins.from, -most), to: addDays(begins.to, -least) };
      return dueAfterLooking(due, looks, key);
    };
    const start = from && addDays(dueAt(from).from, -leadDays);
    const end = until ? dueAt(until).to : over.to;
    return {
      // What has been picked has flowered.
      from: start && picked ? earlier(start, picked) : start,
      over: { from: earlier(over.from, end), to: earlier(over.to, end) },
    };
  });
  return (date) => {
    const begun = spans.filter((span) => !span.from || date >= span.from);
    if (begun.some(({ over }) => date < over.from)) return 'yes';
    return begun.some(({ over }) => date < over.to) ? 'maybe' : 'no';
  };
}

/** Days from sowing until the last of its seed is up. 0 for what did not come from seed there. */
export function daysToShow(
  { id, methodId, actual }: Planting,
  crop: Crop | undefined,
  { observations = [] }: Standing,
): number {
  const { sowDirect: sown } = actual;
  if (!crop || !sown || actual.plantOut) return 0;
  const looks = observations.filter(({ plantingId }) => plantingId === id);
  const ways = crop.methods.filter((method) => firstStage(method) === 'sowDirect');
  const way = ways.find((method) => method.id === methodId) ?? ways[0];
  const due = onDay(addDays(sown, way?.germinationDays?.[1] ?? 0));
  const up = firstSeen(looks, 'germinated') ?? dueAfterLooking(due, looks, 'germinated').to;
  return Math.max(0, daysBetween(sown, up));
}
