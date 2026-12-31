/** Repeat sowings of one crop, so that it does not all come at once. */
import { addDays, daysBetween } from '../dates';
import type { FrostDates, ISODate, Pin } from '../types';
import type { Warmth } from '../weather/warmth';
import { later } from './anchors';
import { type CropChoice, harvestSeason, isPerennial } from './crop';
import { goesByWarmth, growingOf } from './pace';
import {
  cropsBeforeFrost,
  harvestPlan,
  lastStartDate,
  midpoint,
  type Plan,
  planFrom,
  seasonOf,
  startWindow,
} from './resolve';

/** Each sowing is planned over a few days, because nobody sows to the day. */
const SOWING_DAYS = 6;
/** For a crop that says nothing about repeats: what most quick crops are sown at. */
const DEFAULT_INTERVAL_DAYS = 21;
const MOST_SOWINGS = 12;
/** However fast the days grow colder in autumn, nobody goes back to sow sooner than this. */
const LEAST_APART_DAYS = 3;
/** Pickings that are this near to an even gap are given it, because no crop comes to the day. */
const NEAR_DAYS = 3;

export interface SuccessionOptions {
  firstSow: ISODate;
  /** How many sowings to make, the first included. Defaults to as many as the crop suits. */
  count?: number;
  /** Days between the pickings. Without `warmth` the sowings are as far apart as that. */
  intervalDays?: number;
  /**
   * What is usual on the plot. With it, a crop that warmth brings on is sown so that its pickings come
   * at even gaps: what is sown in the cold takes longer, so the next sowing catches it up.
   */
  warmth?: Warmth | null | undefined;
  /** The first sowing as it is planned, where that is known: its picking is what the rest count from. */
  first?: Plan | undefined;
}

export interface RepeatSowing {
  index: number;
  date: ISODate;
  plan: Plan;
  /** The first picking stays where the warmth puts it, and does not go by days again. */
  pinned: Pin[];
}

export interface Succession {
  sowings: RepeatSowing[];
  intervalDays: number;
  /** The last day on which this crop is worth sowing. */
  lastSowDate: ISODate;
  /** True when the season ended the run before `count` was reached. */
  stoppedBySeason: boolean;
}

/** Repeats a sowing at even gaps until the count is reached or the season runs out. */
export function successionPlan(
  choice: CropChoice,
  frost: FrostDates,
  { firstSow, count, intervalDays, warmth, first }: SuccessionOptions,
): Succession {
  const interval = Math.max(
    1,
    Math.round(intervalDays ?? choice.crop.succession?.intervalDays ?? DEFAULT_INTERVAL_DAYS),
  );
  const wanted = Math.max(1, count ?? choice.crop.succession?.maxSowings ?? MOST_SOWINGS);
  const season = seasonOf(choice, frost, firstSow);
  const opens = startWindow(choice, frost, season).from;
  const last = lastStartDate(choice, frost, season);
  const sownOn = (date: ISODate) => {
    const to = addDays(date, Math.min(SOWING_DAYS, interval - 1));
    return planFrom(choice, { from: date, to }, frost);
  };
  const before = first ?? sownOn(firstSow);
  const pickings = warmth ? pickingsOf(choice, before, warmth, frost) : null;

  const sowings: RepeatSowing[] = [
    { index: 0, date: firstSow, plan: sownOn(firstSow), pinned: [] },
  ];
  let stoppedBySeason = false;
  let date = firstSow;
  // The first sowing is the user's own choice of date, so it always stands.
  for (let index = 1; index < wanted; index++) {
    // After a first sowing that jumps the gun, the rest wait for the season.
    const next = pickings
      ? pickings.sownFor(interval * index, later(addDays(date, LEAST_APART_DAYS), opens), last, sownOn)
      : later(addDays(date, interval), opens);
    if (next === null || next > last) {
      stoppedBySeason = true;
      break;
    }
    date = next;
    const usual = sownOn(date);
    const { plan, pinned } = pickings?.settled(interval * index, usual) ?? {
      plan: usual,
      pinned: [],
    };
    if (!cropsBeforeFrost(choice, plan, frost)) {
      stoppedBySeason = true;
      break;
    }
    sowings.push({ index, date, plan, pinned });
  }
  return { sowings, intervalDays: interval, lastSowDate: last, stoppedBySeason };
}

/** Whether the pickings of a crop can be told from the warmth that there usually is. */
const isBroughtOnByWarmth = (choice: CropChoice): boolean =>
  goesByWarmth(choice.method, {}) &&
  !isPerennial(choice.crop) &&
  choice.crop.category !== 'green-manure' &&
  harvestSeason(choice) === null;

/**
 * When later sowings are picked, if the days in the library hold for the first of them. Null for a crop
 * that warmth does not bring on, or that is not picked.
 */
function pickingsOf(choice: CropChoice, first: Plan, warmth: Warmth, frost: FrostDates) {
  const began = first.plantOut ?? first.sowDirect;
  if (!isBroughtOnByWarmth(choice) || !began || !first.firstHarvest) return null;
  const growing = growingOf(choice);
  const [from, picked] = [midpoint(began), midpoint(first.firstHarvest)];
  /** Days by which the warmth puts the first picking after the day that the plan has. */
  const shiftOf = (plan: Plan): number => {
    const ground = plan.plantOut ?? plan.sowDirect;
    if (!ground || !plan.firstHarvest) return 0;
    const [start, due] = [midpoint(ground), midpoint(plan.firstHarvest)];
    const days = daysBetween(start, due);
    return days > 0 ? warmth.sameFrom(from, days, start, growing) - days : 0;
  };
  const pickedFrom = (plan: Plan): number =>
    plan.firstHarvest ? daysBetween(picked, midpoint(plan.firstHarvest)) + shiftOf(plan) : 0;

  return {
    /** The first day from which a sowing is picked so long after the first, or null when none is left. */
    sownFor(
      after: number,
      soonest: ISODate,
      last: ISODate,
      sownOn: (date: ISODate) => Plan,
    ): ISODate | null {
      const isLate = (day: number) => pickedFrom(sownOn(addDays(soonest, day))) >= after;
      let [low, high] = [0, daysBetween(soonest, last)];
      if (high < 0 || !isLate(high)) return null;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (isLate(middle)) high = middle;
        else low = middle + 1;
      }
      return addDays(soonest, low);
    },
    /** The plan with its picking where the warmth puts it. */
    settled(after: number, plan: Plan): { plan: Plan; pinned: Pin[] } {
      const { firstHarvest: usual, sowIndoors, sowDirect, plantOut } = plan;
      if (!usual) return { plan, pinned: [] };
      const off = pickedFrom(plan) - after;
      const shift = shiftOf(plan) - (Math.abs(off) <= NEAR_DAYS ? off : 0);
      if (shift === 0) return { plan, pinned: [] };
      const when = { from: addDays(usual.from, shift), to: addDays(usual.to, shift) };
      const start = (sowIndoors ?? sowDirect ?? plantOut)?.from;
      return {
        plan: { ...plan, ...harvestPlan(choice, plan, frost, when) },
        pinned: [{ stage: 'firstHarvest', sooner: Math.max(0, -shift), ...(start && { start }) }],
      };
    },
  };
}

/** The most sowings worth offering, from a first date to the end of the season. */
export function mostSowings(
  choice: CropChoice,
  frost: FrostDates,
  firstSow: ISODate,
  intervalDays: number,
  known: Pick<SuccessionOptions, 'warmth' | 'first'> = {},
): number {
  return successionPlan(choice, frost, { ...known, firstSow, intervalDays, count: MOST_SOWINGS })
    .sowings.length;
}
