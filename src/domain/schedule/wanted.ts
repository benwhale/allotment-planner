/** When somebody wants to start a crop: on a day, some time in a month, or whenever is best. */
import { addDays, daysBetween, monthOf, monthsIn, yearOf } from '../dates';
import { formatAbout, formatDay, formatRange, monthName } from '../reasons/format';
import type { Crop, CropMethod, DateWindow, FrostDates, ISODate, Variety } from '../types';
import { earlier, later } from './anchors';
import { bestWays, type CropChoice, firstStage, suitedWays, suitOf } from './crop';
import { seasonOf, startWindow } from './resolve';
import { nextStart, nextWindow, withYear } from './start';
import { stageWords, whichVariety } from './words';

/** All of a month from 1 to 12, the next time that it comes. One that has begun still counts. */
export function monthAhead(month: number, today: ISODate): DateWindow {
  const year = yearOf(today) + (month < monthOf(today) ? 1 : 0);
  const from = `${year}-${String(month).padStart(2, '0')}-01`;
  const next = `${addDays(from, 31).slice(0, 8)}01`;
  return { from, to: addDays(next, -1) };
}

/** Whether these days are all of one month, so that its name says it. */
export const isWholeMonth = ({ from, to }: DateWindow): boolean =>
  from.endsWith('-01') && from.slice(0, 7) === to.slice(0, 7) && addDays(to, 1).endsWith('-01');

/** Nobody sows to the day, so a chosen day opens a week. */
const SOWING_DAYS = 6;

/** The days to do it on: what is left of a month that has begun, or a week from a single day. */
export function daysFor({ from, to }: DateWindow, today: ISODate): DateWindow {
  const first = later(from, today);
  return { from: first, to: from === to ? addDays(first, SOWING_DAYS) : later(first, to) };
}

type Growing = Pick<CropChoice, 'crop' | 'variety'>;

/** Days outside the season for starting a crop that nobody would notice. */
const NEAR_DAYS = 10;

/** The season for starting a crop that is on in these days, or the next one to come. */
const seasonAround = (choice: CropChoice, start: DateWindow, frost: FrostDates): DateWindow =>
  nextWindow(choice, frost, addDays(start.from, -NEAR_DAYS));

const isInTime = (start: DateWindow, season: DateWindow) =>
  daysBetween(start.to, season.from) <= NEAR_DAYS;

/** With this much of its best time in a month, a way of growing is as good for it as any other. */
const ENOUGH_DAYS = 14;

/**
 * The way of growing for these days: in April sweetcorn is sown indoors, and in June where it is to
 * grow. It is the one whose best time shares the most days with them, out of those that are in
 * season, or else the one whose time is nearest. The way that the library puts first is the usual
 * one, so it stays that while two weeks of the month are right for it. A way that suits the variety
 * goes before one that does not, which is only for days when nothing else will do.
 */
export function methodFor(
  { crop, variety }: Growing,
  start: DateWindow,
  frost: FrostDates,
): CropMethod {
  const shared = (method: CropMethod) =>
    Math.max(
      ...[-1, 0, 1].map((n) => {
        const { from, to } = startWindow({ crop, variety, method }, frost, yearOf(start.from) + n);
        return daysBetween(later(from, start.from), earlier(to, start.to));
      }),
    );
  const suited = suitedWays({ crop, variety });
  const inSeason = [bestWays({ crop, variety }), suited, crop.methods].map((ways) =>
    ways.filter((method) => isInTime(start, seasonAround({ crop, variety, method }, start, frost))),
  );
  const candidates = inSeason.find((ways) => ways.length > 0) ?? suited;
  const [first, ...others] = candidates.map((method) => ({
    method,
    days: Math.min(shared(method), ENOUGH_DAYS),
  }));
  const best = others.reduce(
    (a, b) => (b.days > a.days ? b : a),
    first as NonNullable<typeof first>,
  );
  return best.method;
}

/**
 * The months in which a crop is usually started, in one way of growing or in any. As long as no
 * variety is chosen, those that are only for a few count as well.
 */
export function usualMonths(
  { crop, variety, method }: Growing & { method?: CropMethod | undefined },
  frost: FrostDates,
  today: ISODate,
): number[] {
  const any = variety?.methods ? bestWays({ crop, variety }) : crop.methods;
  const months = (method ? [method] : any).flatMap((way) => {
    const { window: days, bestUntil } = nextStart({ crop, variety, method: way }, frost, today);
    return monthsIn({ from: days.from, to: bestUntil });
  });
  return [...new Set(months)].sort((a, b) => a - b);
}

/** Why a start is not a good one. */
export type OffSeason =
  /** Outside the time for it. It can next be started with a good chance on these days, in this way. */
  | { why: 'early' | 'late'; next: DateWindow; method: CropMethod }
  /** In a way of growing that is not for its variety. */
  | { why: 'unsuited'; variety: Variety; method: CropMethod };

/**
 * Set when a crop would be started in a way that is not for its variety, or well outside the time
 * for it. The next good time is that of the way of growing that was chosen, or of whichever comes
 * first when none was.
 */
export function offSeason(
  { crop, variety, method }: Growing & { method?: CropMethod | undefined },
  start: DateWindow,
  frost: FrostDates,
): OffSeason | null {
  const way = method ?? methodFor({ crop, variety }, start, frost);
  if (variety && suitOf({ crop, variety }, way) === 'unsuited') {
    return { why: 'unsuited', variety, method: way };
  }
  const choice: CropChoice = { crop, variety, method: way };
  if (isInTime(start, seasonAround(choice, start, frost))) return null;
  const [next] = (method ? [method] : bestWays({ crop, variety }))
    .map((m) => ({ method: m, next: seasonAround({ ...choice, method: m }, start, frost) }))
    .sort((a, b) => a.next.from.localeCompare(b.next.from));
  if (!next) return null;
  // Whichever season is nearer: the one to come, or the one that is over.
  const nearest = startWindow(choice, frost, seasonOf(choice, frost, start.from));
  return { why: start.from < nearest.from ? 'early' : 'late', ...next };
}

/**
 * 'That is late to start', and 'The next good chance is to sow indoors from mid Feb.' Or 'Not how
 * Witkiem Manita is usually grown', and which varieties are.
 */
export function offSeasonWords(
  off: OffSeason,
  crop: Crop,
  today: ISODate,
): { title: string; detail: string } {
  if (off.why === 'unsuited') {
    return {
      title: `Not how ${off.variety.name} is usually grown`,
      detail: whichVariety(crop, off.method) ?? 'Most other varieties suit this better.',
    };
  }
  const { why, next, method } = off;
  const { todo } = stageWords(firstStage(method), crop, method);
  const how = todo.charAt(0).toLowerCase() + todo.slice(1);
  const from = withYear(formatAbout(next.from), next.from, today);
  return {
    title: `That is ${why} to start`,
    detail: `The next good chance is to ${how} from ${from}.`,
  };
}

/** 'Sow indoors in March', 'Plant on Sun 14 Mar', 'Sow outdoors from 14 to 20 Mar' */
export function wantedWords(
  crop: Crop,
  method: CropMethod,
  start: DateWindow,
  today: ISODate,
): string {
  const { todo } = stageWords(firstStage(method), crop, method);
  const when = isWholeMonth(start)
    ? `in ${monthName(start.from)}`
    : start.from === start.to
      ? `on ${formatDay(start.from)}`
      : `from ${formatRange(start)}`;
  return `${todo} ${withYear(when, start.from, today)}`;
}
