/** When a crop can next be started, in which way, and that in words. */
import { daysBetween, yearOf } from '../dates';
import { formatAbout, formatDay } from '../reasons/format';
import type { Crop, CropMethod, DateWindow, FrostDates, ISODate } from '../types';
import { bestWays, type CropChoice, firstStage } from './crop';
import { lastStartDate, nextPlan, startWindow } from './resolve';
import { stageWords } from './words';

/** The season that is open on a day, or else the next one: its best time, and its very last day. */
function nextSeason(choice: CropChoice, frost: FrostDates, today: ISODate) {
  for (let year = yearOf(today) - 1; ; year++) {
    const last = lastStartDate(choice, frost, year);
    if (last >= today) return { best: startWindow(choice, frost, year), last };
  }
}

/** The days on which starting a crop is worth doing, in the season that is open or opens next. */
export function nextWindow(choice: CropChoice, frost: FrostDates, today: ISODate): DateWindow {
  const { best, last } = nextSeason(choice, frost, today);
  return { from: best.from, to: last };
}

/** A way of growing that can begin this soon is taken over a better one that cannot. */
const SOON_DAYS = 14;
/** Ways of growing that crop within about this long of each other are for the same season. */
const SAME_SEASON_DAYS = 120;

/**
 * How the crop is best started from now on: in the way that the library puts first, unless that has
 * to wait for another season, or another way can begin now. A variety is only started in the ways
 * that it is meant for, so beans for autumn wait until then.
 */
export function usualMethod(
  { crop, variety }: Pick<CropChoice, 'crop' | 'variety'>,
  frost: FrostDates,
  today: ISODate,
): CropMethod {
  const ways = bestWays({ crop, variety }).map((method) => {
    const plan = nextPlan({ crop, variety, method }, frost, today);
    const start = plan[firstStage(method)]?.from ?? today;
    const ready = (plan.firstHarvest ?? plan.clear)?.from ?? start;
    return { method, ready, isOpen: daysBetween(today, start) <= SOON_DAYS };
  });
  const soonest = ways.map((w) => w.ready).sort()[0] ?? today;
  const inSeason = ways.filter((w) => daysBetween(soonest, w.ready) <= SAME_SEASON_DAYS);
  const best = inSeason.find((w) => w.isOpen) ?? inSeason[0];
  return (best?.method ?? crop.methods[0]) as CropMethod;
}

export interface Start {
  /** How it is best started from now. */
  method: CropMethod;
  /** The days on which that is worth doing, in the season that is open or opens next. */
  window: DateWindow;
  /** The best time for it ends on this day, as on a seed packet. After that it is late. */
  bestUntil: ISODate;
  isOpen: boolean;
}

/** When a crop can next be started, in its usual way or a given one. */
export function nextStart(
  { crop, variety, method }: Pick<CropChoice, 'crop' | 'variety'> & { method?: CropMethod },
  frost: FrostDates,
  today: ISODate,
): Start {
  const way = method ?? usualMethod({ crop, variety }, frost, today);
  const { best, last } = nextSeason({ crop, variety, method: way }, frost, today);
  return {
    method: way,
    window: { from: best.from, to: last },
    bestUntil: best.to,
    isOpen: best.from <= today,
  };
}

/** From here on the exact last day matters more than the time of the month. */
const CLOSING_DAYS = 14;

/** 'Sow outdoors now, until late Mar', 'Sow indoors from mid Feb' */
export function startWords(
  crop: Crop,
  { method, window: { from, to }, bestUntil, isOpen }: Start,
  today: ISODate,
): string {
  const { todo } = stageWords(firstStage(method), crop, method);
  if (!isOpen) return `${todo} from ${withYear(formatAbout(from), from, today)}`;
  const isLate = bestUntil < today;
  const until = isLate ? to : bestUntil;
  const isClosing = daysBetween(today, until) <= CLOSING_DAYS;
  const end = isClosing ? formatDay(until) : withYear(formatAbout(until), until, today);
  return isLate ? `${todo} now, by ${end} at the latest` : `${todo} now, until ${end}`;
}

/** Nearly a year ahead, a month without its year would be taken for the one just gone. */
export const withYear = (words: string, date: ISODate, today: ISODate) =>
  daysBetween(today, date) > 330 ? `${words} ${yearOf(date)}` : words;
