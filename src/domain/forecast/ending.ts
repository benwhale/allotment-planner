/** Until when a crop goes on being picked, and what is likely to put an end to it. */
import { addDays, daysBetween } from '../dates';
import { AIR_FROST_C, isHarmedBy, nightLow } from '../frost';
import { type ScheduleContext, withVariety } from '../schedule';
import { firstFrostAfter } from '../schedule/resolve';
import type {
  Cover,
  Crop,
  DateWindow,
  FrostSettings,
  Harvest,
  HarvestEnd,
  ISODate,
  Observation,
  ProblemLog,
  Reason,
  WeatherDay,
} from '../types';
import { type Estimate, earlier, later } from './estimate';
import { firstSeen } from './sightings';

export interface Signs {
  observations: readonly Observation[];
  harvests: readonly Pick<Harvest, 'date' | 'final'>[];
  problems: readonly ProblemLog[];
}

export interface Outside {
  weather?: readonly WeatherDay[] | undefined;
  frostSettings?: FrostSettings | undefined;
  cover?: Cover | undefined;
}

export interface Ending {
  last: DateWindow;
  /** What cuts it short, if anything does. */
  by: Reason | null;
}

/** How many days there are still some to pick once something puts an end to a crop: about [least, most]. */
const LASTS_AFTER: Record<Exclude<HarvestEnd, 'frost'>, readonly [number, number]> = {
  bolting: [0, 7],
  blight: [3, 14],
  heat: [3, 10],
  mildew: [10, 28],
};
/** The same when the grower says that it is slowing down. */
const LASTS_WHEN_SLOWING = [7, 21] as const;

/** Peas, lettuces and other cool crops give up in weather like this (research 02 and 05). */
const HOT_C = 27;
const HOT_DAYS = 3;

/** Whoever picks in the last week of a crop finds that it goes on for at least another. */
export const STILL_CROPPING_DAYS = 7;

/**
 * The end of what will first be picked in `first`. `usual` is where the schedule has the last
 * harvest, for a crop that the season ends or that the user has set a date for.
 */
export function endingOf(
  first: Estimate,
  usual: { last: DateWindow; isSet: boolean } | null,
  signs: Signs,
  ctx: ScheduleContext & Outside & { ground: ISODate | null },
): Ending {
  const final = signs.harvests.find((h) => h.final)?.date;
  if (final) return { last: { from: final, to: final }, by: null };

  const { durationDays } = ctx.crop.harvest;
  const running = {
    from: addDays(first.from, durationDays),
    to: addDays(first.to, durationDays),
  };
  const natural = usual
    ? { from: later(usual.last.from, first.from), to: later(usual.last.to, first.to) }
    : running;
  const cut = usual?.isSet ? null : soonestEnd(first, natural, signs, ctx);
  const { from, to } = cut
    ? { from: earlier(natural.from, cut.last.from), to: earlier(natural.to, cut.last.to) }
    : natural;
  const last = { from: later(from, first.from), to: later(to, first.to) };
  return { last: stillGoing(last, signs), by: cut?.by ?? null };
}

/** A crop that is picked in its last week goes on, whatever was expected of it. */
function stillGoing({ from, to }: DateWindow, { harvests }: Signs): DateWindow {
  const picked = harvests
    .map(({ date }) => date)
    .sort()
    .at(-1);
  if (!picked) return { from, to };
  const goesOn = daysBetween(picked, to) < STILL_CROPPING_DAYS;
  return { from: later(from, picked), to: goesOn ? addDays(picked, STILL_CROPPING_DAYS) : to };
}

interface Cut {
  last: DateWindow;
  by: Reason;
}

/** Whichever comes first of the things that end this crop before its time. */
function soonestEnd(
  first: Estimate,
  natural: DateWindow,
  { observations, problems }: Signs,
  ctx: ScheduleContext & Outside & { ground: ISODate | null },
): Cut | null {
  const { crop } = ctx;
  const endsWith = crop.harvest.endsWith ?? [];
  const cuts: Cut[] = [];
  const cut = (by: Reason & { date: ISODate }, [least, most]: readonly [number, number]) =>
    cuts.push({ last: { from: addDays(by.date, least), to: addDays(by.date, most) }, by });
  const endedBy = (what: HarvestEnd, date: ISODate) => ({ kind: 'ends-with', what, date }) as const;

  const bolted = firstSeen(observations, 'bolting');
  if (bolted) cut(endedBy('bolting', bolted), LASTS_AFTER.bolting);
  for (const what of ['blight', 'mildew'] as const) {
    const found = problemThatEnds(what, crop, { problems });
    if (found) cut(endedBy(what, found), LASTS_AFTER[what]);
  }
  const hot = endsWith.includes('heat') ? hotSpell(ctx.weather ?? [], first.from) : null;
  if (hot) cut(endedBy('heat', hot), LASTS_AFTER.heat);
  const frost = frostThatEnds(first, natural, ctx);
  if (frost) cut(endedBy('frost', frost), [0, 0]);
  const milestone = 'cropping-slowing';
  const slowing = firstSeen(observations, milestone);
  if (slowing) cut({ kind: 'observation', milestone, date: slowing }, LASTS_WHEN_SLOWING);
  return (
    cuts
      .filter(({ last }) => last.to < natural.to)
      .sort((a, b) => a.last.to.localeCompare(b.last.to))
      .at(0) ?? null
  );
}

/** The first day on which something was logged that ends this crop, while it is not over. */
export function problemThatEnds(
  what: 'blight' | 'mildew',
  { harvest }: Crop,
  { problems }: Pick<Signs, 'problems'>,
): ISODate | null {
  if (!harvest.endsWith?.includes(what)) return null;
  const dates = problems.filter((p) => !p.resolvedAt && isAbout(p, what)).map(({ date }) => date);
  return dates.sort().at(0) ?? null;
}

/** A log can be for a problem in the library, or have a title of the user's own. */
const isAbout = ({ problemId, title }: ProblemLog, what: 'blight' | 'mildew') =>
  new RegExp(`\\b${what}\\b`, 'i').test(`${problemId?.replaceAll('-', ' ') ?? ''} ${title}`);

/** The first day of the first hot spell from a date on, measured or forecast. */
function hotSpell(days: readonly WeatherDay[], from: ISODate): ISODate | null {
  const hot = days
    .filter((day) => day.date >= from && day.tMaxC >= HOT_C)
    .map(({ date }) => date)
    .sort();
  const start = hot.find((date, i) => hot[i + HOT_DAYS - 1] === addDays(date, HOT_DAYS - 1));
  return start ?? null;
}

/**
 * The frost that ends a crop: the first that has been, or else the usual date of the first one. A
 * hardy crop stands both, though what it gives is less from then on.
 */
function frostThatEnds(
  first: Estimate,
  natural: DateWindow,
  ctx: ScheduleContext & Outside & { ground: ISODate | null },
): ISODate | null {
  const { frost, today, weather = [], cover = 'open', frostSettings } = ctx;
  const grown = withVariety(ctx.crop, ctx.variety);
  if (grown.hardiness === 'hardy') return null;
  const isAutumn = (date: ISODate) => date.slice(5) >= '08-01' || date.slice(5) < '03-01';
  const been = weather
    .filter(({ date }) => date > first.from && date <= today && isAutumn(date))
    .filter((day) => {
      const tMinC = nightLow(day, frostSettings);
      return tMinC <= AIR_FROST_C && isHarmedBy({ tMinC }, grown, cover);
    })
    .map(({ date }) => date)
    .sort()
    .at(0);
  if (been) return been;
  if (!frost || grown.hardiness !== 'tender') return null;
  const usual = firstFrostAfter(ctx.ground ?? first.from, frost);
  // It is past, and the crop is still there: there has been no frost yet to end it.
  if (usual <= today) return addDays(today, STILL_CROPPING_DAYS);
  return usual < natural.to ? usual : null;
}
