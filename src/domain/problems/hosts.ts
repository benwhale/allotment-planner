/** Which plantings a problem is about. */
import { expectationOf, statusOf, withVariety } from '../schedule';
import { isUpInBed, type Placed, showsFrom } from '../tasks';
import type { Crop, ISODate, Problem } from '../types';

/** Whether a crop can get a problem, by itself or as one of its rotation group. */
export const affectsCrop = (
  { affects }: Pick<Problem, 'affects'>,
  { id, rotationGroup }: Pick<Crop, 'id' | 'rotationGroup'>,
): boolean => affects.includes(id) || affects.includes(rotationGroup);

/** How badly a crop has to get a pest (1 to 3) before it is worth covering for it. */
const WORTH_COVERING = 2;

/**
 * Whether a pest is worth a cover on a crop. The library says how badly each crop gets it. A crop of
 * the user's own may say nothing, and goes by its family.
 */
export function isWorthCovering(problem: Problem, crop: Crop): boolean {
  if (crop.problems.length === 0) return affectsCrop(problem, crop);
  return crop.problems.some((p) => p.problemId === problem.id && p.severity >= WORTH_COVERING);
}

/** Whether it can get the problem at all, which some varieties are bred not to. */
export const canGet = (problem: Problem, { ctx }: Placed): boolean =>
  affectsCrop(problem, ctx.crop) && !ctx.variety?.resistances?.includes(problem.id);

const isGone = ({ planting, ctx }: Placed): boolean =>
  ['failed', 'cleared'].includes(statusOf(planting, ctx.today, ctx.crop, ctx.variety));

/** Whether it stands in its bed with leaves above ground on a day. */
export const isUpOn = (placed: Placed, date: ISODate): boolean =>
  !isGone(placed) &&
  isUpInBed(
    placed.planting.methodId,
    placed.ctx.crop,
    expectationOf(placed.planting, placed.ctx),
    date,
  );

/** From the first leaves to the last harvest. Null at either end when nobody can say. */
export function timeUp(placed: Placed): { from: ISODate | null; to: ISODate | null } {
  const { planting, ctx } = placed;
  const e = expectationOf(planting, ctx);
  const last = e.get('lastHarvest') ?? e.get('firstHarvest') ?? e.get('clear');
  return { from: showsFrom(planting.methodId, ctx.crop, e), to: last?.expected.to ?? null };
}

/** The crop with what its variety changes about it. */
export const grownAs = ({ ctx }: Placed): Crop => withVariety(ctx.crop, ctx.variety);
