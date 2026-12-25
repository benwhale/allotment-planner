/** A date that nobody can know: the days between which it lies, and the likeliest of them. */
import { addDays, daysBetween } from '../dates';
import type { DateWindow, ISODate } from '../types';

export interface Estimate extends DateWindow {
  likely: ISODate;
}

export const earlier = (a: ISODate, b: ISODate): ISODate => (a <= b ? a : b);
export const later = (a: ISODate, b: ISODate): ISODate => (a >= b ? a : b);

export const middleOf = ([a, b]: readonly [number, number]): number => Math.round((a + b) / 2);

/** The day in the middle of a stretch of days. */
export const midday = ({ from, to }: DateWindow): ISODate =>
  addDays(from, Math.floor(daysBetween(from, to) / 2));

export const onDay = (date: ISODate): Estimate => ({ from: date, likely: date, to: date });

export const inMiddle = ({ from, to }: DateWindow): Estimate => ({
  from,
  likely: midday({ from, to }),
  to,
});

export const widthOf = ({ from, to }: DateWindow): number => daysBetween(from, to);

export const moved = ({ from, likely, to }: Estimate, days: number): Estimate => ({
  from: addDays(from, days),
  likely: addDays(likely, days),
  to: addDays(to, days),
});

/** Puts the three days in order again after one was moved. The likely day has the last word. */
export const inOrder = ({ from, likely, to }: Estimate): Estimate => ({
  from: earlier(from, likely),
  likely,
  to: later(to, likely),
});

/** None of the three is before its day in `limit`. */
export const notBefore = (estimate: Estimate, limit: Estimate): Estimate => ({
  from: later(estimate.from, limit.from),
  likely: later(estimate.likely, limit.likely),
  to: later(estimate.to, limit.to),
});

export const notAfter = ({ from, likely, to }: Estimate, limit: ISODate): Estimate => ({
  from: earlier(from, limit),
  likely: earlier(likely, limit),
  to: earlier(to, limit),
});

/** The same likely day with so many times the doubt on either side. */
export function stretched({ from, likely, to }: Estimate, share: number): Estimate {
  const side = (days: number) => Math.round(days * share);
  return {
    from: addDays(likely, -side(daysBetween(from, likely))),
    likely,
    to: addDays(likely, side(daysBetween(likely, to))),
  };
}
