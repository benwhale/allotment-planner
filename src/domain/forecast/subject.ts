/** What the forecast of a crop starts from, whether it is sown every year or there for good. */
import { addDays, daysBetween, yearOf } from '../dates';
import { formatRange } from '../reasons/format';
import { choiceOf, type Expectation, isRoughly, perennialSeasons } from '../schedule';
import { yearlyWindow } from '../schedule/anchors';
import { harvestSeason, rootStage } from '../schedule/crop';
import { maturityStage } from '../schedule/resolve';
import type { Crop, DateWindow, ISODate, Planting, Reason, StageKey } from '../types';
import type { YearKind } from '../weather';
import {
  type Estimate,
  inMiddle,
  inOrder,
  midday,
  middleOf,
  moved,
  notBefore,
  widthOf,
} from './estimate';
import { type ForecastContext, type Pace, paceOf } from './pace';
import { asRecorded, recordReason } from './record';
import type { Milestone } from './sightings';

export interface Subject {
  crop: Crop;
  /** Since when what was seen of it is about this harvest. Null = always. */
  since: ISODate | null;
  /** Somebody has sown or planted it, or it was there already. */
  isGrowing: boolean;
  /** What it counts from to begin with. Null when nobody knows, or when its season decides. */
  start: { event: StageKey; date: ISODate; planned: boolean } | null;
  /** The first harvest in a usual year, now that it was started when it was. */
  planned: Estimate;
  /** The same with the weather that there has been, and with how the crop does on this plot. */
  counted: Estimate;
  /** Days that the plan had slipped by already, from starting late. */
  slippedDays: number;
  /** What a milestone makes of the first harvest, if it comes on this day. */
  given: (milestone: Milestone, date: ISODate) => Estimate;
  /** When to look for a milestone, going by when the first harvest is expected. */
  dueBefore: (milestone: Milestone, first: Estimate, since: ISODate | null) => DateWindow;
  /** The part of the year outside which it is not picked, for a crop that the day length ends. */
  season: DateWindow | null;
  /** What there is to say about `counted`. */
  reasons: Reason[];
}

/** Nobody needs telling that the weather has moved a crop by a day or two. */
const WORTH_SAYING_DAYS = 3;
/** Nothing in a garden comes to the day, so a milestone has at least this long either side. */
const LEAST_LEEWAY_DAYS = 4;

// ── Sown or planted for one harvest ──────────────────────────────────────────

/** `first` is when the schedule expects the first harvest. */
export function annual(
  planting: Planting,
  e: Expectation,
  first: DateWindow,
  ctx: ForecastContext,
): Subject {
  const { crop } = ctx;
  const choice = choiceOf(planting, ctx);
  const dates = harvestSeason(choice);
  const pace = paceOf(choice.method, ctx);
  // The weather counts from when it is outside. What was raised in pots had its time indoors.
  const ground = (e.get('sowDirect') ?? e.get('plantOut'))?.expected ?? null;
  const bySeason = dates !== null || !ground;
  const planned = inMiddle(first);
  const { counted, reasons } = bySeason
    ? inSeason(planned, ctx)
    : withWeather(planned, ground, pace, ctx);
  const start = bySeason ? null : startOf(planting, e, first, ctx);
  if (start) {
    const { days, planned: isPlanned, ...from } = start;
    const isRough = isRoughly(planting, start.event);
    const known = { ...(isPlanned && { planned: true }), ...(isRough && { about: true }) };
    reasons.unshift({ kind: 'counted-since', ...from, days, ...known });
  } else {
    reasons.unshift({ kind: 'season', note: `In season ${formatRange(first, { about: true })}` });
  }

  const share = ctx.record?.pace ?? 1;
  const given: Subject['given'] = (milestone, date) => {
    const direct = countedFrom(milestone, date, pace, share);
    return ground ? noVaguer(direct, counted, midday(ground), date) : direct;
  };
  return {
    crop,
    since: null,
    isGrowing: e.established || rootStage(planting.actual) !== null,
    start,
    planned,
    counted,
    slippedDays: e.driftDays,
    given,
    dueBefore: ({ daysToFirstHarvest }, { from: soonest, likely, to }, since) => {
      const day = addDays(likely, -middleOf(daysToFirstHarvest));
      // The nearer in time, the less doubt there is about it.
      const begun = since ?? ground?.from ?? day;
      const part = daysBetween(begun, day) / Math.max(1, daysBetween(begun, likely));
      const side = (days: number) => Math.max(LEAST_LEEWAY_DAYS, Math.round(days * part));
      return {
        from: addDays(day, -side(daysBetween(soonest, likely))),
        to: addDays(day, side(daysBetween(likely, to))),
      };
    },
    season: choice.method.pace === 'daylength' && dates ? seasonAround(dates, first) : null,
    reasons,
  };
}

/** The crop's own yearly season that a window falls in. */
function seasonAround(dates: [string, string], first: DateWindow): DateWindow | null {
  const year = yearOf(first.from);
  const seasons = [year - 1, year].map((y) => yearlyWindow(dates, y));
  return seasons.find(({ from, to }) => from <= first.to && to >= first.from) ?? null;
}

/** What the library counts its days from, and how many those are. */
function startOf(
  planting: Planting,
  e: Expectation,
  first: DateWindow,
  { crop }: ForecastContext,
): (NonNullable<Subject['start']> & { days: [number, number] }) | null {
  const stages = Object.fromEntries(e.stages.map((s) => [s.stage, s.expected]));
  const event = maturityStage(crop, stages);
  const when = event && e.get(event)?.expected;
  if (!event || !when) return null;
  return {
    event,
    date: when.from,
    planned: !planting.actual[event],
    days: [daysBetween(when.from, first.from), daysBetween(when.to, first.to)],
  };
}

type Counted = Pick<Subject, 'counted' | 'reasons'>;

/** The season brings it on, so only what it did here before says more. */
function inSeason(planned: Estimate, { record }: Pick<ForecastContext, 'record'>): Counted {
  if (!record || record.general) return { counted: planned, reasons: [] };
  return { counted: asRecorded(planned, record), reasons: recordReason(record, record.days) };
}

/** From the soonest start in a warm year to the latest in a cool one, at the pace that it has here. */
function withWeather(
  planned: Estimate,
  ground: DateWindow,
  pace: Pace,
  { record }: ForecastContext,
): Counted {
  const share = record?.pace ?? 1;
  const count = (from: ISODate, to: ISODate, year: YearKind) =>
    pace.after(from, Math.round(daysBetween(from, to) * share), year);
  const middle = midday(ground);
  const counted = inOrder({
    from: count(ground.from, planned.from, 'warm'),
    likely: count(middle, planned.likely, 'usual'),
    to: count(ground.to, planned.to, 'cool'),
  });
  const usualDays = daysBetween(middle, planned.likely);
  const ownDays = Math.round(usualDays * share) - usualDays;
  const byWeather = daysBetween(addDays(planned.likely, ownDays), counted.likely);
  return {
    counted,
    reasons: [
      ...(Math.abs(byWeather) >= WORTH_SAYING_DAYS
        ? [{ kind: 'weather-pace' as const, days: byWeather }]
        : []),
      ...(record ? recordReason(record, ownDays) : []),
    ],
  };
}

function countedFrom(
  { daysToFirstHarvest: [least, most], gddToFirstHarvest }: Milestone,
  date: ISODate,
  pace: Pace,
  share: number,
): Estimate {
  const count = (days: number, sum: number | undefined, year: YearKind) =>
    sum !== undefined && pace.reaching
      ? pace.reaching(date, sum * share, days * share, year)
      : pace.after(date, Math.round(days * share), year);
  const [little, much] = gddToFirstHarvest ?? [];
  const half = little !== undefined && much !== undefined ? (little + much) / 2 : undefined;
  return inOrder({
    from: count(least, little, 'warm'),
    likely: count(middleOf([least, most]), half, 'usual'),
    to: count(most, much, 'cool'),
  });
}

/**
 * The library's days have to hold for every variety, so those from the first flowers of a tomato can
 * leave more doubt than there was before. But the doubt about how fast a crop grows shrinks with the
 * time that is left, so a sighting never makes a forecast vaguer.
 */
function noVaguer(direct: Estimate, before: Estimate, start: ISODate, seen: ISODate): Estimate {
  const { likely } = direct;
  const left = Math.max(0, daysBetween(seen, likely));
  const share = Math.min(1, left / Math.max(1, daysBetween(start, likely)));
  const side = (own: number, was: number) => Math.min(own, Math.ceil(was * share));
  return {
    from: addDays(
      likely,
      -side(daysBetween(direct.from, likely), daysBetween(before.from, before.likely)),
    ),
    likely,
    to: addDays(
      likely,
      side(daysBetween(likely, direct.to), daysBetween(before.likely, before.to)),
    ),
  };
}

// ── There for good ───────────────────────────────────────────────────────────

/** A spring is early or late by up to about this. More is a wrong date, or an odd plant. */
const MOST_SHIFT_DAYS = 28;
/** Blossom is out in the same three weeks or so every year. */
const SPRING_LEEWAY_DAYS = 12;

/** The days in which picking begins: a season is as long as it is because some kinds come later. */
function firstOfSeason({ from, to }: DateWindow, { harvest }: Crop): Estimate {
  const length = daysBetween(from, to);
  const doubt = Math.min(length, Math.max(7, length - harvest.durationDays));
  return inMiddle({ from, to: addDays(from, doubt) });
}

/** One season of a tree, or of a planting of strawberries. */
export function lasting(
  season: DateWindow,
  { crop, variety, record }: Pick<ForecastContext, 'crop' | 'variety' | 'record'>,
  isGrowing = true,
): Subject {
  const planned = firstOfSeason(season, crop);
  const { counted, reasons } = inSeason(planned, { record });
  // The library's season holds for every variety, and so do its days from one stage to the next.
  const forAll = (crop.perennial?.harvestWindows ?? [])
    .map((when) => yearlyWindow(when, yearOf(season.from)))
    .sort((a, b) => apart(a, season) - apart(b, season))
    .at(0);
  // Picking begins at one time for a raspberry, and over many weeks for all the kinds of apple. The
  // days from a milestone tell which it is, because they have to hold for every kind.
  const { from: opens, to: closes } = forAll ?? season;
  const usualDay = ({ daysToFirstHarvest: [least, most] }: Milestone) => {
    const begins = firstOfSeason({ from: opens, to: closes }, crop);
    const spread = Math.min(daysBetween(opens, closes), Math.max(widthOf(begins), most - least));
    return addDays(opens, Math.round(spread / 2) - middleOf([least, most]));
  };
  const last = lastSeasonBefore(season, crop, variety);
  return {
    crop,
    since: last && addDays(last, 1),
    isGrowing,
    start: null,
    planned,
    counted,
    slippedDays: 0,
    given: (milestone, date) => {
      const [least, most] = milestone.daysToFirstHarvest;
      const direct = inMiddle({ from: addDays(date, least), to: addDays(date, most) });
      const days = daysBetween(usualDay(milestone), date);
      const shifted = moved(counted, Math.max(-MOST_SHIFT_DAYS, Math.min(MOST_SHIFT_DAYS, days)));
      if (widthOf(direct) < widthOf(shifted)) return direct;
      const soonest = direct.from;
      return notBefore(shifted, { from: soonest, likely: soonest, to: soonest });
    },
    dueBefore: (milestone, first) => {
      const day = addDays(usualDay(milestone), daysBetween(counted.likely, first.likely));
      const [least, most] = milestone.daysToFirstHarvest;
      const side = Math.min(SPRING_LEEWAY_DAYS, Math.max(LEAST_LEEWAY_DAYS, (most - least) / 2));
      return { from: addDays(day, -side), to: addDays(day, side) };
    },
    season: null,
    reasons: [
      { kind: 'season', note: `In season ${formatRange(season, { about: true })}` },
      ...reasons,
    ],
  };
}

const apart = (a: DateWindow, b: DateWindow) => Math.abs(daysBetween(midday(a), midday(b)));

/** The last day of the season before this one. */
function lastSeasonBefore(
  season: DateWindow,
  crop: Crop,
  variety: ForecastContext['variety'],
): ISODate | null {
  const year = yearOf(season.from);
  const ends = perennialSeasons(crop, variety).flatMap((when) =>
    [year - 2, year - 1, year].map((y) => yearlyWindow(when, y).to),
  );
  const before = ends.filter((date) => date < season.from).sort();
  return before.at(-1) ?? null;
}
