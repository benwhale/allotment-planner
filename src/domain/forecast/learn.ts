/**
 * What past seasons say about how crops do on this plot: slower than the library has it, or sooner.
 * One season can be odd, so it takes a few before a record weighs much.
 */
import { addDays, daysBetween, yearOf } from '../dates';
import { expectationOf, isPerennial, isRoughly, perennialSeasons } from '../schedule';
import { yearlyWindow } from '../schedule/anchors';
import type { Crop, Harvest, ISODate, Observation, Planting, Variety } from '../types';
import { widthOf } from './estimate';
import type { ForecastContext } from './pace';
import type { OwnRecord } from './record';
import { firstSeen, milestonesOf } from './sightings';
import { annual, lasting } from './subject';

/** The library counts for as much as this many seasons of one's own (research 10 §5.2). */
const LIBRARY_SEASONS = 3;
/** A season further out than this was odd, or was written down wrongly. It counts as this far. */
const MOST_PACE = 1.25;
const LEAST_PACE = 0.8;
const MOST_DAYS = 21;
/** From so many kinds of crop on, they say something about the plot itself. */
const ENOUGH_CROPS = 3;

/** A planting with what its dates depend on. */
export interface Grown {
  planting: Planting;
  ctx: ForecastContext;
}

type Result = { cropId: string; year: number } & ({ pace: number } | { days: number });

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const within = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value));
/** The mean of what was found, with the library's own value among it so many times. */
const settled = (values: readonly number[], library: number) =>
  (LIBRARY_SEASONS * library + values.reduce((a, b) => a + b, 0)) /
  (LIBRARY_SEASONS + values.length);

function groupBy<T, K>(items: readonly T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
}

/** How each crop that is sown or planted anew has done here, by its id. */
export function learnRecords(grown: readonly Grown[]): (cropId: string) => OwnRecord | undefined {
  const results = grown.flatMap((one) => resultOf(one) ?? []);
  const records = new Map<string, OwnRecord>();
  const paces: number[] = [];
  for (const [cropId, ofCrop] of groupBy(results, (r) => r.cropId)) {
    // However many sowings there were in a year, they had the same weather.
    const years = [...groupBy(ofCrop, (r) => r.year).values()];
    const yearly = (value: (r: Result) => number | undefined) =>
      years.flatMap((year) => {
        const values = year.map(value).filter((v) => v !== undefined);
        return values.length > 0 ? [mean(values)] : [];
      });
    const pace = yearly((r) => ('pace' in r ? r.pace : undefined));
    const days = yearly((r) => ('days' in r ? r.days : undefined));
    if (pace.length > 0) paces.push(mean(pace));
    records.set(cropId, {
      seasons: years.length,
      pace: settled(pace, 1),
      days: Math.round(settled(days, 0)),
    });
  }
  const general: OwnRecord | undefined =
    paces.length >= ENOUGH_CROPS
      ? {
          seasons: new Set(results.map((r) => r.year)).size,
          pace: settled(paces, 1),
          days: 0,
          general: true,
        }
      : undefined;
  return (cropId) => records.get(cropId) ?? general;
}

const STARTS = ['sowIndoors', 'sowDirect', 'plantOut'] as const;

/** What one harvest says: the time that it took against what could be expected in that weather. */
function resultOf({ planting, ctx }: Grown): Result | null {
  const { actual, pinned } = planting;
  const picked = actual.firstHarvest;
  // Without the day on which it was started, nobody knows how long it took.
  if (!picked || isPerennial(ctx.crop) || !STARTS.some((stage) => actual[stage])) return null;
  // A date that is only about right would teach it something that never happened.
  if ([...STARTS, 'firstHarvest' as const].some((stage) => isRoughly(planting, stage))) return null;
  const started = STARTS.filter((stage) => actual[stage]).map((stage) => [stage, actual[stage]]);
  const before: Planting = {
    ...planting,
    actual: Object.fromEntries(started),
    ...(pinned && { pinned: pinned.filter(({ stage }) => STARTS.some((s) => s === stage)) }),
  };
  const then: ForecastContext = { ...ctx, today: picked, record: undefined };
  const e = expectationOf(before, then);
  const first = e.get('firstHarvest')?.expected;
  const ground = (e.get('sowDirect') ?? e.get('plantOut'))?.expected.from;
  if (!first || !ground) return null;
  const { counted, start } = annual(before, e, first, then);
  const year = yearOf(picked);
  if (!start) {
    const days = daysBetween(counted.likely, picked);
    return { cropId: planting.cropId, year, days: within(days, -MOST_DAYS, MOST_DAYS) };
  }
  const usual = daysBetween(ground, counted.likely);
  const took = daysBetween(ground, picked);
  if (usual <= 0 || took <= 0) return null;
  return { cropId: planting.cropId, year, pace: within(took / usual, LEAST_PACE, MOST_PACE) };
}

/** What stays is the same plant every year, so its own past says more than any book. */
export interface Resident {
  crop: Crop;
  variety?: Variety | undefined;
  /** Its own ones, from every year. */
  harvests: readonly Pick<Harvest, 'date'>[];
  observations: readonly Observation[];
}

/** From one year to the next a tree is ready about this many days sooner or later. */
const YEARLY_SPREAD_DAYS = 7;
/** Three plants in four, near enough, are inside this many times the spread. */
const DOUBT_SPREADS = 1.5;

export function learnSeason(
  { crop, variety, harvests, observations }: Resident,
  today: ISODate,
): OwnRecord | undefined {
  const picks = harvests.map(({ date }) => date).sort();
  const [first] = picks;
  if (!first) return undefined;
  let widest = 0;
  const offsets: number[] = [];
  for (let year = yearOf(first) - 1; year <= yearOf(today); year++) {
    for (const when of perennialSeasons(crop, variety)) {
      const season = yearlyWindow(when, year);
      if (season.to >= today) continue;
      const subject = lasting(season, { crop, variety });
      const { since, planned } = subject;
      const isIn = (date: ISODate) => (!since || date >= since) && date <= addDays(season.to, 30);
      const picked = picks.find(isIn);
      if (!picked) continue;
      const seen = milestonesOf(crop).flatMap((milestone) => {
        const date = firstSeen(
          observations.filter((o) => isIn(o.date)),
          milestone.key,
        );
        return date ? [subject.given(milestone, date)] : [];
      });
      // Picking can begin long after it could have, which says nothing about the plant. Where the
      // library itself is unsure by more, as for all the kinds of apple, that much can be true.
      const most = Math.max(MOST_DAYS, widthOf(planned));
      const days = daysBetween((seen.at(-1) ?? planned).likely, picked);
      offsets.push(within(days, -most, most));
      widest = Math.max(widest, widthOf(planned));
    }
  }
  if (offsets.length === 0) return undefined;
  // How far this one can be from the library's date, against how much one year differs from the next.
  const library = Math.max(YEARLY_SPREAD_DAYS, widest / 4) ** 2;
  const yearly = YEARLY_SPREAD_DAYS ** 2;
  const known = 1 / library + offsets.length / yearly;
  const days = Math.round(offsets.reduce((a, b) => a + b, 0) / yearly / known);
  return {
    seasons: offsets.length,
    pace: 1,
    days,
    doubtDays: Math.round(DOUBT_SPREADS * Math.sqrt(1 / known + yearly)),
  };
}
