/** Repeat sowings of one crop, so that it does not all come at once. */
import { addDays, daysBetween } from '../dates';
import type { DateWindow, FrostDates, ISODate, Pin, StageKey } from '../types';
import type { Warmth } from '../weather/warmth';
import { later } from './anchors';
import { type CropChoice, firstStage, harvestSeason, isPerennial } from './crop';
import { goesByWarmth, growingOf } from './pace';
import { isDate } from './reflow';
import {
  cropsBeforeFrost,
  harvestPlan,
  lastStartDate,
  midpoint,
  type Plan,
  planFrom,
  type StoredPlan,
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

/**
 * How far into the usual time for sowing the days in the library hold: the gardening books count them
 * for spring. Of the shares from 0 to a half, this one comes nearest to `thermal.gddToMaturity`,
 * within a week on average, for early, middling and late sowings of the 20 crops that have both.
 */
const USUAL_SHARE = 0.15;

const HARVESTS: readonly StageKey[] = ['firstHarvest', 'lastHarvest', 'clear'];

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
  /**
   * The first sowing as it is planned, where that is known. A picking that is pinned stays as it is,
   * and without `warmth` the other sowings are picked as much later as this one.
   */
  first?: StoredPlan | undefined;
}

export interface RepeatSowing {
  index: number;
  date: ISODate;
  plan: Plan;
  /** With warmth, its first picking stays where that puts it, and does not go by days again. */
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
  const known = first ?? { plan: sownOn(firstSow), pinned: [] };
  const pickings = warmth ? pickingsOf(choice, known, warmth, frost, season) : null;

  // Without the warmth, what is known of the sowing before is the best guess for the next ones.
  const carried = known.pinned.find((pin) => !isDate(pin))?.shiftDays ?? 0;

  const sowings: RepeatSowing[] = [{ index: 0, date: firstSow, ...(pickings?.first ?? known) }];
  let stoppedBySeason = false;
  let date = firstSow;
  // The first sowing is the user's own choice of date, so it always stands.
  for (let index = 1; index < wanted; index++) {
    // After a first sowing that jumps the gun, the rest wait for the season.
    const next = pickings
      ? pickings.sownFor(
          interval * index,
          later(addDays(date, LEAST_APART_DAYS), opens),
          last,
          sownOn,
        )
      : later(addDays(date, interval), opens);
    if (next === null || next > last) {
      stoppedBySeason = true;
      break;
    }
    date = next;
    const usual = sownOn(date);
    const { plan, pinned } =
      pickings?.settled(interval * index, usual) ??
      shifted(choice, { plan: usual, pinned: [] }, carried, frost);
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

/** The plan with its picking so many days after the day that the library has. */
function shifted(
  choice: CropChoice,
  { plan, pinned }: StoredPlan,
  shiftDays: number,
  frost: FrostDates,
): StoredPlan {
  if (shiftDays === 0 || !plan.firstHarvest) return { plan, pinned };
  const start = plan[firstStage(choice.method)]?.from;
  const pin: Pin = { stage: 'firstHarvest', sooner: 0, shiftDays, ...(start && { start }) };
  return {
    plan: { ...plan, ...harvestPlan(choice, plan, frost, undefined, shiftDays) },
    pinned: [...pinned, pin],
  };
}

/**
 * When sowings are picked, if the days in the library hold for one that is early in the usual time.
 * Null for a crop that warmth does not bring on, or that is not picked.
 */
function pickingsOf(
  choice: CropChoice,
  known: StoredPlan,
  warmth: Warmth,
  frost: FrostDates,
  season: number,
) {
  if (!isBroughtOnByWarmth(choice) || !known.plan.firstHarvest) return null;
  const { from: opens, to: closes } = startWindow(choice, frost, season);
  const day = addDays(opens, Math.round(daysBetween(opens, closes) * USUAL_SHARE));
  const usual = planFrom(choice, { from: day, to: day }, frost);
  const usualGround = usual.plantOut ?? usual.sowDirect;
  if (!usualGround) return null;
  const [from, growing] = [midpoint(usualGround), growingOf(choice)];

  /** Days by which the warmth puts the first picking after the day that the library has. */
  const shiftOf = ({ plantOut, sowDirect, firstHarvest }: Plan): number => {
    const ground = plantOut ?? sowDirect;
    if (!ground || !firstHarvest) return 0;
    const start = midpoint(ground);
    const days = daysBetween(start, midpoint(firstHarvest));
    return days > 0 ? warmth.sameFrom(from, days, start, growing) - days : 0;
  };
  const pickedOn = (plan: Plan): ISODate =>
    addDays(midpoint(plan.firstHarvest as DateWindow), shiftOf(plan));
  const moved = (stored: StoredPlan, shift: number) => shifted(choice, stored, shift, frost);

  const isSet = known.pinned.some(({ stage }) => HARVESTS.includes(stage));
  const first = isSet ? known : moved(known, shiftOf(known.plan));
  const began = midpoint(first.plan.firstHarvest ?? known.plan.firstHarvest);
  return {
    first,
    /** The first day from which a sowing is picked so long after the first, or null when none is left. */
    sownFor(
      after: number,
      soonest: ISODate,
      last: ISODate,
      sownOn: (date: ISODate) => Plan,
    ): ISODate | null {
      const due = addDays(began, after);
      const isInTime = (day: number) => pickedOn(sownOn(addDays(soonest, day))) >= due;
      let [low, high] = [0, daysBetween(soonest, last)];
      if (high < 0 || !isInTime(high)) return null;
      while (low < high) {
        const half = Math.floor((low + high) / 2);
        if (isInTime(half)) high = half;
        else low = half + 1;
      }
      return addDays(soonest, low);
    },
    /** The plan with its picking where the warmth puts it. */
    settled(after: number, plan: Plan): StoredPlan {
      const off = daysBetween(addDays(began, after), pickedOn(plan));
      const shift = shiftOf(plan) - (Math.abs(off) <= NEAR_DAYS ? off : 0);
      return moved({ plan, pinned: [] }, shift);
    },
  };
}

/** All the sowings worth offering, from a first date to the end of the season. */
export function mostSowings(
  choice: CropChoice,
  frost: FrostDates,
  firstSow: ISODate,
  intervalDays: number,
  {
    already = 0,
    ...known
  }: Pick<SuccessionOptions, 'warmth' | 'first'> & {
    /** How many there are before the first of these. */
    already?: number;
  } = {},
): RepeatSowing[] {
  const options = { ...known, firstSow, intervalDays, count: MOST_SOWINGS - already };
  return successionPlan(choice, frost, options).sowings;
}
