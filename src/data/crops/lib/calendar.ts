/**
 * A plain reading of the contract's date rules (docs/03-architecture.md §4.5), used by the tests to
 * print every crop as a calendar that a person can check. The app's dates come from domain/schedule.
 */
import { addDays, addWeeks, onYear, yearOf } from '../../../domain/dates';
import type { Crop, CropMethod, DateWindow, MonthDay, Variety } from '../../../domain/types';
import { firstStageOf } from '../../../domain/types';

export interface Frosts {
  lastSafe: string;
  firstMedian: string;
}

export interface Resolved {
  start: DateWindow;
  plantOut?: DateWindow;
  /** When picking begins, from an early start to a late one. */
  firstHarvest: DateWindow;
  /** The first harvest of an early start to the last harvest of a late one. */
  harvest: DateWindow;
}

/** What is grown and how. */
export interface Choice {
  crop: Crop;
  method: CropMethod;
  variety?: Variety;
}

/** A crop that the season brings on still needs about this long before it is worth picking. */
const LEAST_GROWING_DAYS = 60;

const later = (a: string, b: string) => (a > b ? a : b);
const earlier = (a: string, b: string) => (a < b ? a : b);
const shift = (w: DateWindow, days: number): DateWindow => ({
  from: addDays(w.from, days),
  to: addDays(w.to, days),
});

/** The first yearly window that starts on or after a date. */
function nextWindow([from, to]: readonly [MonthDay, MonthDay], earliest: string): DateWindow {
  let year = yearOf(earliest);
  while (onYear(from, year) < earliest) year++;
  return { from: onYear(from, year), to: onYear(to, to < from ? year + 1 : year) };
}

/** Days to first harvest: a method's own figure moves by as much as the variety is quicker or slower. */
function maturity({ crop, method, variety }: Choice): [number, number] {
  const own = variety?.daysToMaturity ?? crop.daysToMaturity;
  if (!method.daysToMaturity) return own;
  return [
    method.daysToMaturity[0] + own[0] - crop.daysToMaturity[0],
    method.daysToMaturity[1] + own[1] - crop.daysToMaturity[1],
  ];
}

function startOf(method: CropMethod, frosts: Frosts, anchor: string): DateWindow {
  const year = yearOf(frosts.lastSafe);
  let start: DateWindow;
  if (method.sowDates) {
    const [from, to] = method.sowDates;
    start = { from: onYear(from, year), to: onYear(to, to < from ? year + 1 : year) };
  } else if (method.sowWeeks) {
    start = {
      from: addWeeks(anchor, method.sowWeeks[0]),
      to: addWeeks(anchor, method.sowWeeks[1]),
    };
  } else throw new Error(`${method.id} has no window`);
  if (method.lastSowWeeks !== undefined) {
    start.to = earlier(start.to, addWeeks(frosts.firstMedian, method.lastSowWeeks));
  }
  if (method.lastSowDate) start.to = earlier(start.to, onYear(method.lastSowDate, year));
  return start;
}

function plantOutOf(method: CropMethod, start: DateWindow, anchor: string): DateWindow | undefined {
  const { weeksToTransplant: weeks, plantOutWeeks } = method;
  if (weeks === undefined) return undefined;
  const ready = { from: addWeeks(start.from, weeks), to: addWeeks(start.to, weeks) };
  if (!plantOutWeeks) return ready;
  return {
    from: later(ready.from, addWeeks(anchor, plantOutWeeks[0])),
    to: earlier(ready.to, addWeeks(anchor, plantOutWeeks[1])),
  };
}

export function resolve(choice: Choice, frosts: Frosts): Resolved {
  const { crop, method, variety } = choice;
  const anchor = method.anchor === 'first-frost' ? frosts.firstMedian : frosts.lastSafe;
  const start = startOf(method, frosts, anchor);
  const plantOut = plantOutOf(method, start, anchor);

  if (crop.perennial) {
    const settled = addDays(start.from, crop.perennial.yearsToFirstHarvest * 365);
    const seasons = variety?.harvestDates ? [variety.harvestDates] : crop.perennial.harvestWindows;
    const windows = seasons
      .map((w) => nextWindow(w, settled))
      .sort((a, b) => a.from.localeCompare(b.from));
    const first = windows[0] ?? { from: '', to: '' };
    const last = windows.map((w) => w.to).sort();
    return {
      start,
      plantOut,
      firstHarvest: { from: first.from, to: first.from },
      harvest: { from: first.from, to: last.at(-1) ?? '' },
    };
  }
  if (method.harvestDates) {
    const dates = variety?.harvestDates ?? method.harvestDates;
    const early = nextWindow(dates, addDays(start.from, LEAST_GROWING_DAYS));
    const late = nextWindow(dates, addDays(start.to, LEAST_GROWING_DAYS));
    return {
      start,
      plantOut,
      firstHarvest: { from: early.from, to: late.from },
      harvest: { from: early.from, to: late.to },
    };
  }
  const [soonest, slowest] = maturity(choice);
  const sown = firstStageOf[method.id] !== 'plantOut';
  const count = crop.maturityFrom === 'transplant' && sown && plantOut ? plantOut : start;
  const frost = frosts.firstMedian;
  const isTender = (variety?.overrides?.hardiness ?? crop.hardiness) === 'tender';
  const beforeFrost = (date: string) => (isTender ? earlier(date, frost) : date); // frost ends it
  const from = addDays(count.from, soonest);
  return {
    start,
    plantOut,
    firstHarvest: { from, to: beforeFrost(addDays(count.to, slowest)) },
    harvest: {
      from,
      to: beforeFrost(addDays(count.to, slowest + crop.harvest.durationDays)),
    },
  };
}

/**
 * When each care job falls, from an early start to a late one. Jobs counted from sowing outdoors,
 * such as thinning, are left out for plants raised indoors.
 */
export function careDates(
  { crop, method }: Choice,
  r: Resolved,
): { name: string; when: DateWindow }[] {
  const first = firstStageOf[method.id];
  return crop.care.flatMap(({ name, afterStage, offsetDays }) => {
    if (afterStage === 'sowDirect' && first !== 'sowDirect') return [];
    const anchor =
      afterStage === 'firstHarvest'
        ? r.firstHarvest
        : afterStage === 'plantOut'
          ? (r.plantOut ?? r.start)
          : r.start;
    return [{ name, when: shift(anchor, offsetDays) }];
  });
}
