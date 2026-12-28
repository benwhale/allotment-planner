/** What the sheet of a bed says of the day that the map shows. */
import { daysBetween, yearOf } from '@/domain/dates';
import { capital, formatAbout, formatRange, listOf } from '@/domain/reasons/format';
import { cropNoun, harvestWords, isRoughly, titleOf } from '@/domain/schedule';
import type { Crop, DateWindow, HarvestForecast, ISODate } from '@/domain/types';
import type { Grown } from '../model/grown';
import { pickingOf } from '../model/picking';
import { isThereOn } from './beds';

/** 'about mid May', or '12 May' once that has been logged. */
const dayWords = (day: ISODate, isLogged: boolean): string =>
  isLogged ? formatRange({ from: day, to: day }) : `about ${formatAbout(day)}`;

/** 'In the bed from 12 May to about early Oct.' With the year, if it is not the one that is shown. */
function stayWords(
  { ground, expectation, planting }: Grown,
  date: ISODate,
  pickedUntil: ISODate | undefined,
): string {
  const { from = null, until: planned = null } = ground ?? {};
  const wentIn = expectation.get('plantOut') ?? expectation.get('sowDirect');
  const { clear, lastHarvest } = planting.actual;
  // A crop that runs late is there for as long as there is some to pick.
  const isLater = planned && !clear && pickedUntil && pickedUntil > planned;
  const until = isLater ? pickedUntil : planned;
  const start =
    from && dayWords(from, wentIn?.state === 'done' && !isRoughly(planting, wentIn.stage));
  const isLogged =
    until === clear
      ? !isRoughly(planting, 'clear')
      : until === lastHarvest && !isRoughly(planting, 'lastHarvest');
  const end = until && dayWords(until, isLogged);
  const yearOfDay = (day: ISODate) => (yearOf(day) === yearOf(date) ? '' : ` ${yearOf(day)}`);
  if (from && start && until && end) {
    // Both are in the year that stands at the end, or each has its own.
    const isOneYear = yearOf(from) === yearOf(until);
    const [first, last] = [isOneYear ? '' : yearOfDay(from), yearOfDay(until)];
    return `In the bed from ${start}${first} to ${end}${last}.`;
  }
  if (from && start)
    return `In the bed ${from > date ? 'from' : 'since'} ${start}${yearOfDay(from)}.`;
  return until && end ? `In the bed until ${end}${yearOfDay(until)}.` : 'Stays in the bed.';
}

/** 'Ready to lift from early Sep to mid Oct.' */
export const readyWords = (crop: Crop, season: DateWindow): string =>
  `Ready to ${harvestWords(crop).verb.toLowerCase()} from ${formatRange(season, { about: true })}.`;

export interface CropLine {
  id: string;
  name: string;
  detail: string;
}

/** What goes in later than this is not what comes next. */
const NEXT_DAYS = 365;

/** What stands in a bed on a day, and then what goes in within the year after it. */
export function cropsThen(
  here: readonly Grown[],
  date: ISODate,
  forecasts?: ReadonlyMap<string, HarvestForecast>,
): CropLine[] {
  const there = here.filter((g) => isThereOn(g, date));
  const next = here
    .flatMap((g) => (g.ground?.from && g.ground.from > date ? [{ g, from: g.ground.from }] : []))
    .filter(({ from }) => daysBetween(date, from) <= NEXT_DAYS)
    .sort((a, b) => a.from.localeCompare(b.from));
  return [...there, ...next.map(({ g }) => g)].map((g) => {
    const { crop, variety } = g.ctx;
    // From the first day that it is there, so that the words stay the same as the date goes on.
    const day = g.ground?.from && g.ground.from > date ? g.ground.from : date;
    const picking = pickingOf(g, day, forecasts?.get(g.planting.id));
    return {
      id: g.planting.id,
      name: titleOf(crop, variety?.name ?? g.planting.varietyName),
      detail: [stayWords(g, date, picking?.season.to), picking && readyWords(crop, picking.season)]
        .filter(Boolean)
        .join(' '),
    };
  });
}

/** In one line: 'Growing leeks and apples. About half free for 6 weeks, until garlic.' */
export function bedThenWords(
  here: readonly Grown[],
  trees: readonly string[],
  gap: string | null,
  date: ISODate,
): string {
  const nouns = here.filter((g) => isThereOn(g, date)).map((g) => cropNoun(g.ctx.crop));
  const growing = [...new Set([...nouns, ...trees])];
  if (growing.length === 0) return `${gap ?? 'Nothing growing'}.`;
  return [`Growing ${listOf(growing, 'and')}.`, gap && `${capital(gap)}.`]
    .filter(Boolean)
    .join(' ');
}
