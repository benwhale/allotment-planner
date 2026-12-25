/** A planting with what its dates depend on, as everything about sharing ground needs it. */
import { groundPeriod, type ScheduleContext, type Scheduled, withVariety } from '../schedule';
import type { Crop, ISODate, Planting } from '../types';

export interface Grower {
  planting: Scheduled & Pick<Planting, 'id' | 'bedId' | 'hostId' | 'region' | 'layout' | 'spacing'>;
  ctx: ScheduleContext;
}

export const cropOf = ({ ctx }: Grower): Crop => withVariety(ctx.crop, ctx.variety);

/** Its time in the ground, as `groundPeriod` has it. */
export interface Stay {
  /** Null = already there. */
  from: ISODate | null;
  /** The first day it is gone. Null = it stays. */
  until: ISODate | null;
  /** The day it could be gone if the room were wanted. */
  soonest?: ISODate | null | undefined;
}

/** What is this near to its end makes way for others: a lettuce comes out, and a squash goes in. */
export const MAKES_WAY_DAYS = 14;

/** Whether two crops are in the ground at the same time, for as short as that may be. */
export const isThereWith = (a: Stay, b: Stay): boolean =>
  (a.until === null || b.from === null || a.until > b.from) &&
  (b.until === null || a.from === null || b.until > a.from);

/** The same for two plantings. One that failed before it went in, or never got there, is nowhere. */
export function growAtOnce(a: Grower, b: Grower): boolean {
  const [one, other] = [a, b].map(({ planting, ctx }) => groundPeriod(planting, ctx));
  return Boolean(one && other && isThereWith(one, other));
}
