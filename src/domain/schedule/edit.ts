/** What to store when the user moves a date, or says that something has happened. */
import { daysBetween } from '../dates';
import type { Crop, DateWindow, ISODate, Planting, StageKey } from '../types';
import { isLifted, isPerennial, rootStage, STAGES } from './crop';
import {
  basePlan,
  expectationOf,
  modelled,
  reflow,
  type ScheduleContext,
  type Scheduled,
} from './reflow';
import type { MovableStage, Pin, Plan, StoredPlan } from './resolve';

/**
 * The dates to store so that `stage` is due in `when`, and stays there. All else that the user set is
 * stored as it was, so moving a date and moving it back changes nothing. For a stage that has
 * happened, change its date with `logStage` instead.
 */
export function editWindow(
  planting: Scheduled,
  stage: MovableStage,
  when: DateWindow,
  ctx: ScheduleContext,
): StoredPlan {
  const base = basePlan(planting, ctx);
  const plan: Plan = { ...base.stored, [stage]: when };
  const root = rootStage(plan);
  const start = root && !isPerennial(ctx.crop) ? plan[root]?.from : undefined;
  const others = base.pins.filter((pin) => pin.stage !== stage);
  const pinnedBy = (sooner: number): Pin[] => [
    ...others,
    { stage, sooner, ...(start && { start }) },
  ];
  // The lead it needs is what it would be put back by without one, if nothing after it cut it short.
  const pinned = pinnedBy(0).filter((pin) => STAGES.indexOf(pin.stage) <= STAGES.indexOf(stage));
  const plain = expectationOf({ ...planting, plan, pinned }, ctx).get(stage)?.due;
  const hasLead = stage === 'plantOut' || stage === 'firstHarvest';
  const sooner = hasLead && plain ? Math.max(0, daysBetween(when.from, plain.from)) : 0;
  return filledIn(planting, ctx, { plan, pinned: pinnedBy(sooner) });
}

/**
 * The dates to store so that a stage follows from the others again after `editWindow` pinned it. One
 * that only the user could want, such as clearing a perennial, goes. The first stage has nothing to
 * follow, so its date stays.
 */
export function resetWindow(
  planting: Scheduled,
  stage: MovableStage,
  ctx: ScheduleContext,
): StoredPlan {
  const base = basePlan(planting, ctx);
  const plan: Plan = { ...base.stored };
  const pinned = base.pins.filter((pin) => pin.stage !== stage);
  if (stage !== rootStage(plan)) {
    delete plan[stage];
    const when = modelled(stage, plan, base.choice, base.frost);
    if (when) plan[stage] = when;
  }
  return filledIn(planting, ctx, { plan, pinned });
}

/** Gives every stage that is not pinned the date that it has when the crop is started on time. */
function filledIn(planting: Scheduled, ctx: ScheduleContext, stored: StoredPlan): StoredPlan {
  const plan = { ...stored.plan };
  const root = rootStage(plan);
  const onTime = { ...ctx, today: root ? (plan[root] as DateWindow).from : ctx.today };
  const { methodId } = planting;
  const due = reflow({ methodId, ...stored, actual: {} }, onTime);
  const isPinned = (stage: StageKey) => stored.pinned.some((pin) => pin.stage === stage);
  for (const s of STAGES) if (plan[s] && due[s] && !isPinned(s)) plan[s] = due[s];
  return { plan, pinned: stored.pinned };
}

/**
 * The change to store when a stage happens. For a crop that is lifted whole, the last harvest also
 * clears the ground.
 */
export function logStage(
  planting: Pick<Planting, 'actual'>,
  stage: StageKey,
  date: ISODate | null,
  crop: Crop,
): Pick<Planting, 'actual'> {
  const actual = { ...planting.actual };
  const stages: StageKey[] = stage === 'lastHarvest' && isLifted(crop) ? [stage, 'clear'] : [stage];
  for (const s of stages) {
    if (date) actual[s] = date;
    else delete actual[s];
  }
  return { actual };
}
