/** Weather that does harm: blight, gales, heat and dry spells. */
import { addDays, monthOf } from '../dates';
import { growthOn } from '../schedule';
import { supportOf } from '../spacing';
import type { Placed } from '../tasks';
import type { Cover, DateWindow, ISODate, Problem, Reason, WeatherDay } from '../types';
import type { Timeline } from '../water';
import { rainAhead, rainBetween, USEFUL_RAIN_MM } from '../weather';
import { canGet, grownAs, isUpOn } from './hosts';

export interface Risk {
  /** Days on which the weather is so. */
  window: DateWindow;
  plants: Placed[];
  reasons: Reason[];
}

/** How far ahead a forecast of wind, heat or rain is worth acting on. */
const AHEAD_DAYS = 3;

// ── Blight ───────────────────────────────────────────────────────────────────

/** The Hutton criteria: each of two days in a row at least so warm, and damp for so many hours. */
const HUTTON = { minC: 10, humidHours: 6, days: 2 };
/** Blight shows about a week after the weather that suits it, so that is how long to look. */
export const BLIGHT_SHOWS_DAYS = 7;
/** Further ahead than this, nobody knows how damp the air will be. */
const SURE_DAYS = 5;

const suitsBlight = ({ tMinC, humidHours90 }: WeatherDay) =>
  tMinC >= HUTTON.minC && (humidHours90 ?? 0) >= HUTTON.humidHours;

export type BlightPeriod = DateWindow & { minC: number; humidHours: number };

/** Every Hutton period in the days given, past and ahead, oldest first. */
export function blightPeriods(days: readonly WeatherDay[]): BlightPeriod[] {
  const periods: (BlightPeriod & { days: number })[] = [];
  for (const day of days.filter(suitsBlight).sort((a, b) => a.date.localeCompare(b.date))) {
    const humidHours = day.humidHours90 ?? 0;
    const last = periods.at(-1);
    if (last && addDays(last.to, 1) === day.date) {
      last.to = day.date;
      last.days++;
      last.minC = Math.min(last.minC, day.tMinC);
      last.humidHours = Math.min(last.humidHours, humidHours);
    } else {
      periods.push({ from: day.date, to: day.date, days: 1, minC: day.tMinC, humidHours });
    }
  }
  return periods.filter((p) => p.days >= HUTTON.days).map(({ days: _, ...period }) => period);
}

export function blightRisk(
  plantings: readonly Placed[],
  problem: Problem,
  weather: readonly WeatherDay[],
  today: ISODate,
): Risk | null {
  const sure = weather.filter((day) => day.date <= addDays(today, SURE_DAYS));
  const periods = blightPeriods(sure).filter(
    ({ from, to }) =>
      addDays(to, BLIGHT_SHOWS_DAYS) >= today && problem.activeMonths.includes(monthOf(from)),
  );
  // Of several, the one that is on or comes next. The days between them are not blight weather.
  const next = periods.find(({ to }) => to >= today) ?? periods.at(-1);
  if (!next) return null;
  const plants = plantings.filter(
    (placed) =>
      canGet(problem, placed) && periods.some(({ to }) => isUpOn(placed, to > today ? to : today)),
  );
  return {
    window: { from: next.from, to: next.to },
    plants,
    reasons: periods.map((period) => ({ kind: 'blight-weather', ...period })),
  };
}

// ── Wind ─────────────────────────────────────────────────────────────────────

/** Gusts that pull at canes and covers, and gusts that break them (research 03 §6). */
export const GUSTS_KMH = { strong: 50, severe: 70 };
/** From this height on, plants rock in the wind. */
const TALL_CM = 100;
/** Covers that are only pegged down. */
const LOOSE_COVERS: ReadonlySet<Cover> = new Set(['fleece', 'mesh', 'cloche']);

export const isLooselyCovered = ({ cover }: Placed) => LOOSE_COVERS.has(cover);

/** The strongest gusts in the next days. */
export function windRisk(
  plantings: readonly Placed[],
  problems: readonly Problem[],
  weather: readonly WeatherDay[],
  today: ISODate,
): (Risk & { kmh: number }) | null {
  const windy = soon(weather, today).filter((day) => (day.gustKmh ?? 0) >= GUSTS_KMH.strong);
  const worst = windy.reduce<WeatherDay | null>(
    (most, day) => (!most || (day.gustKmh ?? 0) > (most.gustKmh ?? 0) ? day : most),
    null,
  );
  const kmh = worst?.gustKmh;
  if (!worst || kmh === undefined) return null;
  return {
    kmh,
    window: { from: windy[0]?.date ?? worst.date, to: windy.at(-1)?.date ?? worst.date },
    plants: plantings.filter(
      (placed) =>
        isUpOn(placed, worst.date) &&
        (isLooselyCovered(placed) || isShakenOn(placed, problems, worst.date)),
    ),
    reasons: [{ kind: 'gusts', kmh, date: worst.date }],
  };
}

/** Whether it is half grown, and tall, held up, or known to rock in the wind, as kale does. */
function isShakenOn(placed: Placed, problems: readonly Problem[], date: ISODate): boolean {
  const { planting, cover, ctx } = placed;
  if (cover === 'greenhouse' || cover === 'polytunnel') return false;
  const crop = grownAs(placed);
  const support = supportOf(planting, crop, ctx.company?.way === 'climbs');
  // What was there already is a wall or a fence, which holds.
  if (support === 'existing') return false;
  const isKnown = problems.some((p) => p.trigger === 'wind' && canGet(p, placed));
  if (!isKnown && support === 'none' && crop.height.cm < TALL_CM) return false;
  return (growthOn(planting, date, ctx)?.stage ?? 0) >= 2;
}

// ── Heat ─────────────────────────────────────────────────────────────────────

const HOT_C = 27;

const isUnderGlass = ({ cover }: Placed) =>
  cover === 'greenhouse' || cover === 'polytunnel' || cover === 'coldframe' || cover === 'cloche';

/** Leafy crops that run to seed in the heat, and whatever cooks under glass. */
export function heatRisk(
  plantings: readonly Placed[],
  weather: readonly WeatherDay[],
  today: ISODate,
): { inside: Risk; outside: Risk } | null {
  const hot = soon(weather, today).filter((day) => day.tMaxC >= HOT_C);
  const [first, last] = [hot[0], hot.at(-1)];
  if (!first || !last) return null;
  const hottest = hot.reduce((most, day) => (day.tMaxC > most.tMaxC ? day : most));
  const up = plantings.filter((placed) => isUpOn(placed, first.date));
  const risk = (plants: Placed[]): Risk => ({
    window: { from: first.date, to: last.date },
    plants,
    reasons: [{ kind: 'hot', tMaxC: hottest.tMaxC, date: hottest.date }],
  });
  return {
    inside: risk(up.filter(isUnderGlass)),
    outside: risk(up.filter((placed) => !isUnderGlass(placed) && endsInHeat(placed))),
  };
}

const endsInHeat = ({ ctx }: Placed) => ctx.crop.harvest.endsWith?.includes('heat') ?? false;

// ── Dry spells ───────────────────────────────────────────────────────────────

const DRY_DAYS = 10;
/** Rain ahead that puts an end to a dry spell. */
const BREAKS_MM = 5;

/** What a dry spell and then a soaking do to crops that swell. */
const DRY_SPELL_PROBLEMS = ['blossom-end-rot', 'fruit-splitting', 'common-scab'] as const;
export type DrySpellProblem = (typeof DRY_SPELL_PROBLEMS)[number];

export function drySpellRisk(
  plantings: readonly Placed[],
  problems: readonly Problem[],
  weather: readonly WeatherDay[],
  { days: rain, today, todayIndex }: Timeline,
  hour = 12,
): (Risk & { problemIds: DrySpellProblem[] }) | null {
  if ((rain[todayIndex]?.fallenMm ?? 0) >= USEFUL_RAIN_MM) return null;
  const past = rain.slice(0, todayIndex);
  // Back to the last useful rain, or to a day that nobody knows the rain of.
  const dry = past.slice(
    past.findLastIndex((day) => day.rainMm >= USEFUL_RAIN_MM || day.source === 'filled') + 1,
  );
  const [first] = dry;
  if (!first || dry.length < DRY_DAYS) return null;
  const ahead = rainAhead(weather, { date: today, hour }, AHEAD_DAYS * 24);
  if (ahead.mm >= BREAKS_MM) return null;
  const harms = (problem: Problem | undefined, placed: Placed) =>
    problem !== undefined &&
    canGet(problem, placed) &&
    problem.activeMonths.includes(monthOf(today)) &&
    !isUnderRoof(placed) &&
    isUpOn(placed, today);
  const problemOf = (id: string) => problems.find((problem) => problem.id === id);
  const plants = plantings.filter((placed) =>
    DRY_SPELL_PROBLEMS.some((id) => harms(problemOf(id), placed)),
  );
  return {
    window: { from: first.date, to: addDays(today, AHEAD_DAYS) },
    plants,
    problemIds: DRY_SPELL_PROBLEMS.filter((id) =>
      plants.some((placed) => harms(problemOf(id), placed)),
    ),
    reasons: [
      { kind: 'rain', mm: rainBetween(dry, first.date, addDays(today, -1)), days: dry.length },
    ],
  };
}

/** Rain never gets there, so a dry spell changes nothing. */
const isUnderRoof = ({ cover }: Placed) => cover === 'greenhouse' || cover === 'polytunnel';

const soon = (weather: readonly WeatherDay[], today: ISODate): WeatherDay[] =>
  weather
    .filter((day) => day.date >= today && day.date <= addDays(today, AHEAD_DAYS))
    .sort((a, b) => a.date.localeCompare(b.date));
