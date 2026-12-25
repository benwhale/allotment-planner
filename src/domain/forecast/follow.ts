/** Which ground comes free later or sooner than planned, and what was to go in there next. */
import { addDays, daysBetween } from '../dates';
import { overlapFraction } from '../geometry';
import {
  asPlanned,
  expectationOf,
  groundPeriod,
  isInBed,
  isPerennial,
  statusOf,
} from '../schedule';
import { growTogether } from '../spacing';
import type { ISODate } from '../types';
import { later, midday } from './estimate';
import type { Foreseen } from './plot';

/** When the ground below a crop comes free: as it was planned, and as it looks now. */
export interface Release {
  planned: ISODate;
  now: ISODate;
  /** Positive = later than planned. */
  slipDays: number;
  /** It is over already: it failed, or somebody has cleared it. */
  isOver: boolean;
}

/** Null for what stays from year to year, and when nobody knows when it will be over. */
export function releaseOf({ planting, ctx, forecast }: Foreseen): Release | null {
  if (isPerennial(ctx.crop)) return null;
  const period = groundPeriod(planting, ctx);
  const clear = asPlanned(planting, ctx).clear;
  if (!period?.until || !clear) return null;
  const planned = midday(clear);
  const status = statusOf(planting, ctx.today, ctx.crop, ctx.variety);
  const isOver = status === 'failed' || status === 'cleared';
  let now = period.until;
  const e = expectationOf(planting, ctx);
  if (!isOver) {
    // What stands till it is wanted, such as leeks, makes room when somebody pulls it up.
    if (ctx.crop.harvest.style === 'stand') return null;
    // Until somebody has looked, nobody knows when it will be over, so ask first.
    if (!forecast || forecast.status === 'check') return null;
    const [usual, clearing] = [e.get('lastHarvest')?.expected, e.get('clear')?.expected];
    if (usual && clearing) {
      // Not from `period.until`: that has moved on already for what is still there past its time.
      const moved = addDays(
        midday(clearing),
        daysBetween(midday(usual), midday(forecast.lastHarvest)),
      );
      now = later(moved, addDays(ctx.today, 1));
    }
  }
  return { planned, now, slipDays: daysBetween(planned, now), isOver };
}

/** Ground that two plantings have in common, however little of it. */
const SHARED = 0.1;
/** Somebody who plans the next crop this long before the first is over means to clear that sooner. */
const OVERLAP_DAYS = 35;

export const isOnSameGround = (a: Foreseen, b: Foreseen): boolean => {
  const [mine, theirs] = [a.planting.region, b.planting.region];
  if (a.planting.bedId === null || a.planting.bedId !== b.planting.bedId) return false;
  return (
    !mine ||
    !theirs ||
    overlapFraction(mine, theirs) > SHARED ||
    overlapFraction(theirs, mine) > SHARED
  );
};

/** The day that is in the plan, also when that has gone by. */
export const plannedInBed = ({ planting: { plan } }: Foreseen): ISODate | null =>
  (plan.plantOut ?? plan.sowDirect)?.from ?? null;

/** When something that is not in its bed yet is due there. Null once it is. */
export function dueInBed({ planting, ctx }: Foreseen): ISODate | null {
  if (planting.failed || isInBed(expectationOf(planting, ctx))) return null;
  return groundPeriod(planting, ctx)?.from ?? null;
}

/** What was planned to follow a crop on its ground, soonest first. */
export function followersOf(first: Foreseen, all: readonly Foreseen[], planned: ISODate) {
  const began = groundPeriod(first.planting, first.ctx)?.from ?? '';
  return all
    .flatMap((next) => {
      const from = next === first ? null : dueInBed(next);
      if (!from || from <= began || from < addDays(planned, -OVERLAP_DAYS)) return [];
      const isApart = !isOnSameGround(first, next) || growTogether(first.planting, next.planting);
      return isApart ? [] : [{ next, from }];
    })
    .sort((a, b) => a.from.localeCompare(b.from));
}
