/** When somebody wants to start a crop: on a day, some time in a month, or whenever is best. */
import { addDays, daysBetween, monthOf, yearOf } from '../dates';
import { formatAbout, formatDay, formatRange, monthName } from '../reasons/format';
import type { Crop, CropMethod, DateWindow, FrostDates, ISODate } from '../types';
import { earlier, later } from './anchors';
import { type CropChoice, firstStage } from './crop';
import { seasonOf, startWindow } from './resolve';
import { nextWindow, withYear } from './start';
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

/**
 * The way of growing whose time for starting shares the most days with these, or else comes the
 * nearest: in April sweetcorn is sown indoors, and in June where it is to grow.
 */
export function methodFor(
  { crop, variety }: Pick<CropChoice, 'crop' | 'variety'>,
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
  const [first, ...others] = crop.methods.map((method) => ({ method, days: shared(method) }));
  const best = others.reduce(
    (a, b) => (b.days > a.days ? b : a),
    first as NonNullable<typeof first>,
  );
  return best.method;
}

export interface OffSeason {
  isEarly: boolean;
  /** When it can next be started with a good chance. */
  next: DateWindow;
}

/** Days outside the season for starting a crop that nobody would notice. */
const NEAR_DAYS = 10;

/** Set when a crop would be started well outside the time for it. */
export function offSeason(
  choice: CropChoice,
  start: DateWindow,
  frost: FrostDates,
): OffSeason | null {
  const next = nextWindow(choice, frost, addDays(start.from, -NEAR_DAYS));
  if (daysBetween(start.to, next.from) <= NEAR_DAYS) return null;
  // Whichever season is nearer: the one to come, or the one that is over.
  const nearest = startWindow(choice, frost, seasonOf(choice, frost, start.from));
  return { isEarly: start.from < nearest.from, next };
}

/** 'That is late to start', and 'The next good time here is from mid Feb.' */
export function offSeasonWords(
  { isEarly, next }: OffSeason,
  today: ISODate,
): { title: string; detail: string } {
  const from = withYear(formatAbout(next.from), next.from, today);
  return {
    title: `That is ${isEarly ? 'early' : 'late'} to start`,
    detail: `The next good time here is from ${from}.`,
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
