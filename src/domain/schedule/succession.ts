/** Repeat sowings of one crop, so that it does not all come at once. */
import { addDays, yearOf } from '../dates';
import type { FrostDates, ISODate } from '../types';
import { later } from './anchors';
import type { CropChoice } from './crop';
import { cropsBeforeFrost, lastStartDate, type Plan, planFrom, startWindow } from './resolve';

/** Each sowing is planned over a few days, because nobody sows to the day. */
const SOWING_DAYS = 6;
/** For a crop that says nothing about repeats: what most quick crops are sown at. */
const DEFAULT_INTERVAL_DAYS = 21;
const MOST_SOWINGS = 12;

export interface SuccessionOptions {
  firstSow: ISODate;
  /** How many sowings to make, the first included. Defaults to as many as the crop suits. */
  count?: number;
  intervalDays?: number;
}

export interface Succession {
  sowings: { index: number; date: ISODate; plan: Plan }[];
  intervalDays: number;
  /** The last day on which this crop is worth sowing. */
  lastSowDate: ISODate;
  /** True when the season ended the run before `count` was reached. */
  stoppedBySeason: boolean;
}

/** Repeats a sowing every so many days until the count is reached or the season runs out. */
export function successionPlan(
  choice: CropChoice,
  frost: FrostDates,
  { firstSow, count, intervalDays }: SuccessionOptions,
): Succession {
  const interval = Math.max(
    1,
    Math.round(intervalDays ?? choice.crop.succession?.intervalDays ?? DEFAULT_INTERVAL_DAYS),
  );
  const wanted = Math.max(1, count ?? choice.crop.succession?.maxSowings ?? MOST_SOWINGS);
  const { opens, last } = seasonFor(choice, frost, firstSow);
  const sowings: Succession['sowings'] = [];
  let stoppedBySeason = false;
  let date = firstSow;
  for (let index = 0; index < wanted; index++) {
    // After a first sowing that jumps the gun, the rest wait for the season.
    if (index > 0) date = later(addDays(date, interval), opens);
    const end = addDays(date, Math.min(SOWING_DAYS, interval - 1));
    const plan = planFrom(choice, { from: date, to: end }, frost);
    // The first sowing is the user's own choice of date, so it always stands.
    if (index > 0 && (date > last || !cropsBeforeFrost(choice, plan, frost))) {
      stoppedBySeason = true;
      break;
    }
    sowings.push({ index, date, plan });
  }
  return { sowings, intervalDays: interval, lastSowDate: last, stoppedBySeason };
}

/** When the season that a first sowing belongs to opens, and the last day worth sowing on. */
function seasonFor(choice: CropChoice, frost: FrostDates, firstSow: ISODate) {
  const year = yearOf(firstSow);
  // A window that opened last autumn can still be running.
  const [before, now] = [year - 1, year].map((y) => ({
    opens: startWindow(choice, frost, y).from,
    last: lastStartDate(choice, frost, y),
  })) as [Season, Season];
  return before.last >= firstSow && before.opens <= firstSow ? before : now;
}

interface Season {
  opens: ISODate;
  last: ISODate;
}

/** The most sowings worth offering, from a first date to the end of the season. */
export function mostSowings(
  choice: CropChoice,
  frost: FrostDates,
  firstSow: ISODate,
  intervalDays: number,
): number {
  return successionPlan(choice, frost, { firstSow, intervalDays, count: MOST_SOWINGS }).sowings
    .length;
}
