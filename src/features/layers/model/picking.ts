/** When there is next something to pick in a bed. */
import { addDays, daysBetween } from '@/domain/dates';
import { capital, formatAbout, listOf, monthName, plural } from '@/domain/reasons/format';
import { cropNoun, isLifted, isPerennial, seasonAhead } from '@/domain/schedule';
import type { DateWindow, HarvestForecast, ISODate } from '@/domain/types';
import type { Grown } from './grown';

export interface Picking {
  /** 'French beans' */
  noun: string;
  /** From the first day that it may be ready to the last. */
  season: DateWindow;
}

/** Soon is within so many days. */
const SOON_DAYS = 30;
/** What is further off than this is next year's business. */
const HORIZON_DAYS = 365;

type Forecast = Pick<HarvestForecast, 'firstHarvest' | 'lastHarvest'>;
/** A forecast is about the season that comes next today. One this far from it is another. */
const SAME_SEASON_DAYS = 120;

/** The season as the forecast has it, which moves with the weather and with what was seen. */
export function asForecast(season: DateWindow, forecast: Forecast | undefined): DateWindow {
  if (!forecast) return season;
  const { from } = forecast.firstHarvest;
  if (Math.abs(daysBetween(season.from, from)) > SAME_SEASON_DAYS) return season;
  return { from, to: forecast.lastHarvest.to };
}

/**
 * The season of a planting that is open on a day, or else the next one. It starts when the forecast
 * says, as on every other screen, if there is one.
 */
export function pickingOf(
  { planting, ctx, expectation, ground }: Grown,
  date: ISODate,
  forecast?: Forecast,
): Picking | null {
  if (planting.failed || !ground) return null;
  const noun = cropNoun(ctx.crop);
  if (isPerennial(ctx.crop)) {
    const season = seasonAhead(expectation, { ...ctx, today: date });
    return season && { noun, season: asForecast(season, forecast) };
  }
  const [first, last] = [expectation.get('firstHarvest'), expectation.get('lastHarvest')];
  if (!first) return null;
  const isOver = last?.state === 'done';
  const picked = last?.expected.to ?? addDays(first.expected.to, ctx.crop.harvest.durationDays);
  const inBed = ground.until && addDays(ground.until, -1);
  // Leeks and roots wait in the ground until somebody says that the last of them are out.
  const isWaiting = isLifted(ctx.crop) && !isOver;
  const until = isOver ? addDays(picked, -1) : picked;
  const to = inBed && (isWaiting || inBed < until) ? inBed : until;
  const planned = { from: first.expected.from, to };
  const foreseen = isOver ? planned : asForecast(planned, forecast);
  // What is lifted can wait in the ground, so its bed says until when, and not the crop.
  const end = isWaiting && foreseen.from <= to ? to : foreseen.to;
  if (end >= date) return { noun, season: { from: foreseen.from, to: end } };
  // Chard that nobody has cleared is cut once more in spring, for as long as it stands.
  const { again } = expectation;
  return again && again.to >= date && (!inBed || inBed >= date) ? { noun, season: again } : null;
}

export type Ripeness = 'now' | 'soon' | 'later';

export interface BedPicking {
  when: Ripeness;
  from: ISODate;
  /** What is picked first, each once. */
  nouns: readonly string[];
}

/** What comes first of all that is in a bed or on its way there, and when. */
export function pickingOn(all: readonly Picking[], date: ISODate): BedPicking | null {
  const ahead = all
    .filter(({ season }) => season.from <= addDays(date, HORIZON_DAYS))
    .sort((a, b) => a.season.from.localeCompare(b.season.from));
  const [first] = ahead;
  if (!first) return null;
  const { from } = first.season;
  const isAsRipe = ({ season }: Picking) =>
    from <= date ? season.from <= date : season.from === from;
  const nouns = [...new Set(ahead.filter(isAsRipe).map(({ noun }) => noun))];
  const days = daysBetween(date, from);
  return { when: days <= 0 ? 'now' : days <= SOON_DAYS ? 'soon' : 'later', from, nouns };
}

const weeksUntil = (from: ISODate, date: ISODate) =>
  Math.max(1, Math.round(daysBetween(date, from) / 7));

/** For a plate: 'Now', '3 wks', 'Jul'. */
export function pickingShort({ when, from }: BedPicking, date: ISODate): string {
  if (when === 'now') return 'Now';
  if (when === 'later') return monthName(from).slice(0, 3);
  const weeks = weeksUntil(from, date);
  return `${weeks} ${weeks === 1 ? 'wk' : 'wks'}`;
}

/** For a list: 'Leeks and kale now', 'Rhubarb in about 3 weeks', 'Strawberries from early Jun'. */
export function pickingWords(picking: BedPicking | null, date: ISODate): string {
  if (!picking) return 'Nothing to pick in the year ahead';
  const { when, from, nouns } = picking;
  const time = {
    now: 'now',
    soon: `in about ${plural(weeksUntil(from, date), 'week')}`,
    later: `from ${formatAbout(from)}`,
  };
  return `${capital(listOf(nouns, 'and'))} ${time[when]}`;
}
