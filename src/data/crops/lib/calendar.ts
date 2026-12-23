/**
 * A plain reading of the contract's date rules (docs/03-architecture.md §4.5), used by the tests to
 * print every crop as a calendar that a person can check. The app's dates come from domain/schedule.
 */
import { addDays, addWeeks, onYear, yearOf } from '../../../domain/dates';
import type { Crop, CropMethod, DateWindow, MonthDay } from '../../../domain/types';
import { firstStageOf } from '../../../domain/types';

export interface Frosts {
  lastSafe: string;
  firstMedian: string;
}

export interface Resolved {
  start: DateWindow;
  plantOut?: DateWindow;
  /** The first harvest of an early start to the last harvest of a late one. */
  harvest: DateWindow;
}

const later = (a: string, b: string) => (a > b ? a : b);
const earlier = (a: string, b: string) => (a < b ? a : b);

/** The first yearly window that starts after a date. */
function nextWindow([from, to]: readonly [MonthDay, MonthDay], after: string): DateWindow {
  let year = yearOf(after);
  while (onYear(from, year) <= after) year++;
  return { from: onYear(from, year), to: onYear(to, to < from ? year + 1 : year) };
}

export function resolve(crop: Crop, method: CropMethod, frosts: Frosts): Resolved {
  const year = yearOf(frosts.lastSafe);
  const anchor = method.anchor === 'first-frost' ? frosts.firstMedian : frosts.lastSafe;
  let start: DateWindow;
  if (method.sowDates) {
    const [from, to] = method.sowDates;
    start = { from: onYear(from, year), to: onYear(to, to < from ? year + 1 : year) };
  } else if (method.sowWeeks) {
    start = {
      from: addWeeks(anchor, method.sowWeeks[0]),
      to: addWeeks(anchor, method.sowWeeks[1]),
    };
  } else throw new Error(`${crop.id} ${method.id} has no window`);
  if (method.lastSowWeeks !== undefined) {
    start.to = earlier(start.to, addWeeks(frosts.firstMedian, method.lastSowWeeks));
  }
  if (method.lastSowDate) start.to = earlier(start.to, onYear(method.lastSowDate, year));

  let plantOut: DateWindow | undefined;
  if (method.weeksToTransplant !== undefined) {
    const { weeksToTransplant: weeks, plantOutWeeks } = method;
    plantOut = { from: addWeeks(start.from, weeks), to: addWeeks(start.to, weeks) };
    if (plantOutWeeks) {
      plantOut = {
        from: later(plantOut.from, addWeeks(anchor, plantOutWeeks[0])),
        to: earlier(plantOut.to, addWeeks(anchor, plantOutWeeks[1])),
      };
    }
  }

  if (crop.perennial) {
    const settled = (date: string) =>
      addDays(date, (crop.perennial?.yearsToFirstHarvest ?? 0) * 365);
    const windows = crop.perennial.harvestWindows.map((w) => nextWindow(w, settled(start.from)));
    const from = windows.map((w) => w.from).sort()[0] ?? '';
    return {
      start,
      plantOut,
      harvest: {
        from,
        to:
          windows
            .map((w) => w.to)
            .sort()
            .at(-1) ?? '',
      },
    };
  }
  if (method.harvestDates) {
    return { start, plantOut, harvest: nextWindow(method.harvestDates, start.from) };
  }
  const [soonest, slowest] = method.daysToMaturity ?? crop.daysToMaturity;
  const sown = firstStageOf[method.id] !== 'plantOut';
  const count = crop.maturityFrom === 'transplant' && sown && plantOut ? plantOut : start;
  const last = addDays(count.to, slowest + crop.harvest.durationDays);
  return {
    start,
    plantOut,
    harvest: {
      from: addDays(count.from, soonest),
      to: crop.hardiness === 'tender' ? earlier(last, frosts.firstMedian) : last, // frost ends it
    },
  };
}
