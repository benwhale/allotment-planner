/** Whether the ground of a planting has come free, so that something else could go there. */
import { daysBetween } from '@/domain/dates';
import { expectationOf, type ScheduleContext, statusOf } from '@/domain/schedule';
import type { ISODate, Planting } from '@/domain/types';

/** After this long, what grew there before is only history. */
const NEWS_DAYS = 90;

export interface FreePlace {
  /** It never went in, so it is not offered again. */
  isUnused: boolean;
}

/** Undefined while it stands there, or is still to go in, and when it was gone long ago. */
export function freePlaceOf(planting: Planting, ctx: ScheduleContext): FreePlace | undefined {
  const { crop, today } = ctx;
  if (!planting.bedId || !today) return undefined;
  const { lapsed } = expectationOf(planting, ctx);
  // Given up in its pots, it has no day on which it left the bed.
  const { plantOut, clear } = planting.actual;
  const isUnused = lapsed || Boolean(planting.failed && !plantOut && !clear);
  const status = statusOf(planting, today, crop);
  if (!isUnused && status !== 'failed' && status !== 'cleared') return undefined;
  const due = [planting.plan.sowDirect, planting.plan.plantOut, planting.plan.sowIndoors];
  const day: ISODate | undefined = isUnused
    ? due
        .flatMap((window) => window?.to ?? [])
        .sort()
        .at(-1)
    : (planting.actual.clear ?? planting.actual.lastHarvest);
  return day && daysBetween(day, today) <= NEWS_DAYS ? { isUnused } : undefined;
}
