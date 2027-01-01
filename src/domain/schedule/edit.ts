/** What to store when the user moves a date, or says that something has happened. */
import { daysBetween } from '../dates';
import type { Crop, DateWindow, ISODate, Pin, Planting, StageKey } from '../types';
import { hardenOffDays, isLifted, isPerennial, rootStage, STAGES } from './crop';
import {
  asPlanned,
  basePlan,
  expectationOf,
  isDate,
  modelled,
  type ScheduleContext,
  type Scheduled,
} from './reflow';
import type { Lead, MovableStage, Plan, StoredPlan } from './resolve';

/** How much later warmth makes a harvest stays known, for when the user lets go of a date of theirs. */
const isSetOn = (pin: Pin, stage: StageKey): boolean => pin.stage === stage && isDate(pin);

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
  const others = base.pins.filter((pin) => !isSetOn(pin, stage));
  const pinnedBy = (lead: Lead): Pin[] => [...others, { stage, ...lead, ...(start && { start }) }];
  // The lead it needs is what it would be put back by without one, if nothing after it cut it short.
  const bare = pinnedBy({ sooner: 0, hardenDays: 0 });
  const before = bare.filter((pin) => STAGES.indexOf(pin.stage) <= STAGES.indexOf(stage));
  const plain = expectationOf({ ...planting, plan, pinned: before }, ctx).get(stage)?.due;
  const hasLead = stage === 'plantOut' || stage === 'firstHarvest';
  const sooner = hasLead && plain ? Math.max(0, daysBetween(when.from, plain.from)) : 0;
  const begun = stage === 'plantOut' ? planting.actual.hardenOff : undefined;
  const hardenDays = begun ? Math.max(0, daysBetween(begun, when.from)) : Infinity;
  const isCutShort = hardenDays < hardenOffDays(base.choice);
  const pinned = pinnedBy({ sooner, ...(isCutShort && { hardenDays }) });
  return filledIn(planting, ctx, { plan, pinned });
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
  const pinned = base.pins.filter((pin) => !isSetOn(pin, stage));
  if (stage !== rootStage(plan)) {
    delete plan[stage];
    const when = modelled(stage, plan, base.choice, base.frost);
    if (when) plan[stage] = when;
  }
  return filledIn(planting, ctx, { plan, pinned });
}

/**
 * Gives every stage that is not pinned the date that it has when the crop is started on time.
 *
 * A perennial that was added as growing already gets none, because nobody planned to plant it. When
 * the day it went in is taken back, it is not a plan that came to nothing: it has always been there.
 */
function filledIn(
  { methodId, plan: before }: Scheduled,
  ctx: ScheduleContext,
  { plan, pinned }: StoredPlan,
): StoredPlan {
  const isPinned = (stage: string) => pinned.some((pin) => pin.stage === stage && isDate(pin));
  const pick = (dates: Plan, keep: (stage: string) => boolean): Plan =>
    Object.fromEntries(Object.entries(dates).filter(([stage]) => keep(stage)));
  const chosen = pick(plan, isPinned);
  if (isPerennial(ctx.crop) && !rootStage(before) && !rootStage(chosen)) {
    return { plan: chosen, pinned };
  }
  const due = asPlanned({ methodId, plan, pinned, actual: {} }, ctx);
  return { plan: { ...plan, ...pick(due, (stage) => !isPinned(stage)) }, pinned };
}

/**
 * The change to store when a stage happens. For a crop that is lifted whole, the last harvest also
 * clears the ground. A date that is only about right is marked as such.
 */
export function logStage(
  planting: Pick<Planting, 'actual' | 'about'>,
  stage: StageKey,
  date: ISODate | null,
  crop: Crop,
  { isRough = false }: { isRough?: boolean } = {},
): Pick<Planting, 'actual'> & { about?: Planting['about'] | undefined } {
  const actual = { ...planting.actual };
  const about = { ...planting.about };
  const stages: StageKey[] = stage === 'lastHarvest' && isLifted(crop) ? [stage, 'clear'] : [stage];
  for (const s of stages) {
    if (date) actual[s] = date;
    else delete actual[s];
    if (date && isRough) about[s] = date;
    else delete about[s];
  }
  if (Object.keys(about).length > 0) return { actual, about };
  return planting.about ? { actual, about: undefined } : { actual };
}

/** Whether the day on which a stage happened is only about right. */
export const isRoughly = (
  { actual, about }: Pick<Planting, 'actual' | 'about'>,
  stage: StageKey,
): boolean => actual[stage] !== undefined && about?.[stage] === actual[stage];
