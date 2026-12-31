/** When a crop can go into the ground: at its best time, or once other crops have made way. */
import { daysBetween } from '../dates';
import { type Outlook, outlookFor, seasonFor } from '../grow-list';
import { type Dated, planned } from '../grow-list/slot';
import { repeated, usualRepeat } from '../grow-list/stand';
import {
  bestWays,
  type CropChoice,
  firstStage,
  frostUnderCover,
  groundPeriod,
  isLikeOutside,
  methodOf,
  midpoint,
  planForGap,
  seasonOf,
  startWindow,
} from '../schedule';
import type { Packet } from '../seeds';
import type { Bed, Crop, CropMethod, FrostDates, GrowItem, ISODate, Variety } from '../types';
import type { Warmth } from '../weather/warmth';

/** What stays for years has gone by then. */
export const FOR_GOOD: ISODate = '9999-12-31';

/** In the ground from one day to another, on which it is gone. */
export interface Stay {
  from: ISODate;
  until: ISODate;
}

export const isTogether = (a: Stay, b: Stay): boolean => a.from < b.until && b.from < a.until;

/** Dates for a crop, with its repeat sowings. */
export interface Chance extends Stay {
  /** The day on which it could be out if something else needed the ground. */
  soonest: ISODate;
  method: CropMethod;
  /** One or more, the first of them first. */
  sowings: readonly Dated[];
  /** How far into the usual time for starting it: 0 at its beginning, 1 at its end. */
  late: number;
  /** Days that young plants wait in their pots for the ground. */
  holdDays: number;
  /** Days that it is started after the time that is usual for it. */
  overdueDays: number;
  /** The share of its harvest that is lost to starting later, from 0 to 1. */
  lost: number;
}

/** A crop on the list, with what the library knows about it. */
export interface Wanted {
  item: GrowItem;
  crop: Crop;
  variety: Variety | undefined;
  /** What there is in the seed box to start it from. */
  packet?: Packet | undefined;
}

export interface Timing {
  outlook: Outlook;
  /** At the time that was asked for, or else at its best time. Null when it is too late this season. */
  best: Chance | null;
  /** The time that somebody gave does not wait for the ground. */
  isDated: boolean;
  /** Once the ground is free, and out again before it is needed. */
  between(from: ISODate, to: ISODate): Chance | null;
  /**
   * With dates that were found in another way. Null when that is too late in the season, or when most
   * of the harvest is lost to it, unless that `isEnough`.
   */
  onDates(method: CropMethod, dated: Dated, isEnough?: boolean): Chance | null;
}

/** For how long there is something to pick. */
function pickingDays({ plan: { firstHarvest, lastHarvest, clear } }: Dated): number {
  const end = lastHarvest ?? clear;
  return firstHarvest && end ? daysBetween(midpoint(firstHarvest), midpoint(end)) : 0;
}

/** Later than this after the usual time, or with more of the harvest lost, it is not worth it. */
const MOST_OVERDUE_DAYS = 14;
const MOST_LOST = 0.4;

export function timingOf(
  { item, crop, variety }: Wanted,
  cover: Bed['cover'],
  {
    frost: open,
    today,
    warmth: outside,
  }: { frost: FrostDates; today: ISODate; warmth?: Warmth | null | undefined },
): Timing {
  const frost = frostUnderCover(open, cover);
  const warmth = isLikeOutside(cover) ? outside : null;
  const { seasonYear, succession, start, methodId } = item;
  const outlook = outlookFor({ crop, variety }, item, frost, today);
  const repeat = succession ? usualRepeat(crop) : undefined;

  const chance = (method: CropMethod, first: Dated, holdDays = 0) => {
    const choice: CropChoice = { crop, variety, method };
    const sowings = repeated(first, { choice, frost, warmth, before: [], repeat });
    const stays = sowings.map((dated) => {
      const ground = groundPeriod(
        { ...dated, methodId: method.id },
        { crop, variety, frost, today },
      );
      const { from, until, soonest } = ground ?? {};
      return { from: from ?? today, until: until ?? FOR_GOOD, soonest: soonest ?? FOR_GOOD };
    });
    const from = stays.map((s) => s.from).sort()[0] as ISODate;
    const until = stays
      .map((s) => s.until)
      .sort()
      .at(-1) as ISODate;
    const soonest = stays
      .map((s) => s.soonest)
      .sort()
      .at(-1) as ISODate;
    const start = first.plan[firstStage(method)]?.from ?? from;
    const usual = startWindow(choice, frost, seasonOf(choice, frost, start));
    const length = Math.max(1, daysBetween(usual.from, usual.to));
    const picking = pickingDays(first);
    return {
      method,
      sowings,
      from,
      until,
      soonest,
      late: Math.min(1, Math.max(0, daysBetween(usual.from, start) / length)),
      holdDays,
      overdueDays: Math.max(0, daysBetween(usual.to, start)),
      picking,
      lost: best && best.picking > 0 ? Math.max(0, 1 - picking / best.picking) : 0,
    };
  };

  let best: (Chance & { picking: number }) | null = null;
  if (outlook.seasonYear <= seasonYear) best = chance(outlook.method, planned(outlook.plan));

  const isWorthIt = ({ overdueDays, lost }: Chance) =>
    overdueDays <= MOST_OVERDUE_DAYS && lost <= MOST_LOST;
  const known = new Map<string, Chance | null>();
  const others = methodId
    ? []
    : bestWays({ crop, variety }).filter((method) => method.id !== outlook.method.id);
  const ways = [methodId ? methodOf(crop, methodId) : outlook.method, ...others];
  const search = (from: ISODate, to: ISODate): Chance | null => {
    const end = to === FOR_GOOD ? null : to;
    for (const method of ways) {
      const gap = planForGap({ crop, variety, method }, frost, { from, to: end }, today);
      if (!gap || gap.overrunDays > 0) continue;
      if (seasonFor(crop, { plan: gap.plan, seasonYear }) > seasonYear) continue;
      const found = chance(method, planned(gap.plan, gap.pinned), gap.holdDays);
      if (!isWorthIt(found)) continue;
      if (found.from >= from && found.until <= to) return found;
    }
    return null;
  };
  return {
    outlook,
    best,
    isDated: start !== undefined && !outlook.isPast,
    onDates(method, dated, isEnough = false) {
      if (seasonFor(crop, { plan: dated.plan, seasonYear }) > seasonYear) return null;
      const found = chance(method, dated);
      if (isEnough) return found.overdueDays <= MOST_OVERDUE_DAYS ? found : null;
      return isWorthIt(found) ? found : null;
    },
    between(from, to) {
      const key = `${from} ${to}`;
      let found = known.get(key);
      if (found === undefined) {
        found = search(from, to);
        known.set(key, found);
      }
      return found;
    },
  };
}
