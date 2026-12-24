/** When somebody wants to start a crop: on a day, some time in a month, or whenever is best. */
import { addDays, daysBetween, monthOf, monthsIn, yearOf } from '../dates';
import { formatAbout, formatDay, formatRange, monthName } from '../reasons/format';
import type { Crop, CropMethod, DateWindow, FrostDates, ISODate } from '../types';
import { earlier, later } from './anchors';
import { type CropChoice, firstStage } from './crop';
import { seasonOf, startWindow } from './resolve';
import { nextStart, nextWindow, withYear } from './start';
import { stageWords } from './words';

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
 * one, so it stays that while two weeks of the month are right for it.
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
  const inSeason = crop.methods.filter((method) =>
    isInTime(start, seasonAround({ crop, variety, method }, start, frost)),
  );
  const [first, ...others] = (inSeason.length > 0 ? inSeason : crop.methods).map((method) => ({
    method,
    days: Math.min(shared(method), ENOUGH_DAYS),
  }));
  const best = others.reduce(
    (a, b) => (b.days > a.days ? b : a),
    first as NonNullable<typeof first>,
  );
  return best.method;
}

/** The months in which a crop is usually started, in one way of growing or in any. */
export function usualMonths(
  { crop, variety, method }: Growing & { method?: CropMethod | undefined },
  frost: FrostDates,
  today: ISODate,
): number[] {
  const months = (method ? [method] : crop.methods).flatMap((way) => {
    const { window: days, bestUntil } = nextStart({ crop, variety, method: way }, frost, today);
    return monthsIn({ from: days.from, to: bestUntil });
  });
  return [...new Set(months)].sort((a, b) => a - b);
}

export interface OffSeason {
  isEarly: boolean;
  /** When it can next be started with a good chance, and in which way. */
  next: DateWindow;
  method: CropMethod;
}

/**
 * Set when a crop would be started well outside the time for it. The next good time is that of the
 * way of growing that was chosen, or of whichever comes first when none was.
 */
export function offSeason(
  { crop, variety, method }: Growing & { method?: CropMethod | undefined },
  start: DateWindow,
  frost: FrostDates,
): OffSeason | null {
  const way = method ?? methodFor({ crop, variety }, start, frost);
  const choice: CropChoice = { crop, variety, method: way };
  if (isInTime(start, seasonAround(choice, start, frost))) return null;
  const [next] = (method ? [method] : crop.methods)
    .map((m) => ({ method: m, next: seasonAround({ ...choice, method: m }, start, frost) }))
    .sort((a, b) => a.next.from.localeCompare(b.next.from));
  // Whichever season is nearer: the one to come, or the one that is over.
  const nearest = startWindow(choice, frost, seasonOf(choice, frost, start.from));
  return next ? { isEarly: start.from < nearest.from, ...next } : null;
}

/** 'That is late to start', and 'The next good chance is to sow indoors from mid Feb.' */
export function offSeasonWords(
  { isEarly, next, method }: OffSeason,
  crop: Crop,
  today: ISODate,
): { title: string; detail: string } {
  const { todo } = stageWords(firstStage(method), crop, method);
  const how = todo.charAt(0).toLowerCase() + todo.slice(1);
  const from = withYear(formatAbout(next.from), next.from, today);
  return {
    title: `That is ${isEarly ? 'early' : 'late'} to start`,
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
