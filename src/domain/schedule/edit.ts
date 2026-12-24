/** What to store when the user moves a date, or says that something has happened. */
import { addDays, daysBetween } from '../dates';
import type { Crop, CropMethod, DateWindow, ISODate, Planting, StageKey } from '../types';
import { later } from './anchors';
import { firstStage, hardenOffDays, isLifted, rootStage, STAGES } from './crop';
import {
  type Base,
  basePlan,
  expectationOf,
  HARVEST_STAGES,
  isPutBack,
  lateBy,
  modelled,
  move,
  notBefore,
  plantOutAfter,
  reflow,
  type ScheduleContext,
  type Scheduled,
  startsOf,
} from './reflow';
import {
  type Pins,
  PLANTING_DAYS,
  type Plan,
  planFrom,
  plantingAgeDays,
  plantOutWindow,
  type StoredPlan,
} from './resolve';

/** A start moved by more than this is another season's, so dates set for the old one are not. */
const ANOTHER_SEASON_DAYS = 183;

/**
 * The dates to store so that `stage` is due in `when`, and stays there. Moving a start that has not
 * happened plans the rest afresh, with its waits for the frost. After that, moving one stage carries
 * the ones that depend on it. For a stage that has happened, change its date with `logStage` instead.
 *
 * Hardening off that starts later puts planting out back, so that the plants get their full time.
 * Started earlier, it just gives them longer: the day for planting out stays.
 */
export function editWindow(
  planting: Scheduled,
  stage: StageKey,
  when: DateWindow,
  ctx: ScheduleContext,
): StoredPlan {
  const base = basePlan(planting, ctx);
  const { plan: old, choice, frost } = base;
  const { method } = choice;
  const { actual } = planting;
  const now = expectationOf(planting, ctx);
  const sown = (now.get('sowIndoors') ?? now.get('sowDirect'))?.expected;
  let plan: Plan = { ...old, [stage]: when };
  const pinned: Pins = { ...base.pinned, [stage]: 0 };

  if (stage === firstStage(method) && !rootStage(actual)) {
    const was = old[stage];
    if (was && Math.abs(daysBetween(was.from, when.from)) > ANOTHER_SEASON_DAYS) {
      return { plan: planFrom(choice, when, frost), pinned: { [stage]: 0 } };
    }
    // Plants that wait for a bed still do.
    const isWaiting = stage !== 'plantOut' && old.plantOut && pinned.plantOut !== undefined;
    const out = isWaiting ? plantOutAfter(old, when, method) : undefined;
    const fresh = planFrom(choice, when, frost, out);
    plan = { ...fresh, ...old, ...startsOf(fresh) };
  } else if (stage === 'plantOut') {
    plan.plantOut = plantOutFor(when, old, sown, method);
    if (actual.hardenOff && plan.hardenOff) {
      // It has begun, so when they go out sooner than it takes, that is what the user wants.
      delete pinned.hardenOff;
      if (daysBetween(actual.hardenOff, when.from) < hardenOffDays(choice)) {
        plan.hardenOff = { from: actual.hardenOff, to: actual.hardenOff };
        pinned.hardenOff = 0;
      }
    }
  } else if (stage === 'hardenOff' && old.plantOut) {
    const out = plantOutAfter(old, sown, method);
    const ready = addDays(when.from, hardenOffDays(choice));
    if (ready > out.from) {
      const putOff = { from: ready, to: later(out.to, addDays(ready, PLANTING_DAYS)) };
      plan.plantOut = plantOutFor(putOff, old, sown, method);
      pinned.plantOut = 0;
    }
  }
  const at = HARVEST_STAGES.indexOf(stage);
  for (const next of at < 0 ? [] : HARVEST_STAGES.slice(at + 1)) {
    const own = old[next];
    if (!own || pinned[next] === undefined) continue;
    // Moving the harvest past a pinned date takes that along, and moving it right over lets it go.
    if (now.get(next)?.pinned && own.to >= when.from) plan[next] = notBefore(own, when);
    else delete pinned[next];
  }
  return withRest(planting, ctx, base, { plan, pinned }, stage);
}

/**
 * The dates to store so that a stage follows from the others again after `editWindow` pinned it. One
 * that only the user could want, such as clearing a perennial, goes. The first stage has nothing to
 * follow, so its date stays.
 */
export function resetWindow(
  planting: Scheduled,
  stage: StageKey,
  ctx: ScheduleContext,
): StoredPlan {
  const base = basePlan(planting, ctx);
  const { choice, frost } = base;
  const plan: Plan = { ...base.plan };
  const pinned: Pins = { ...base.pinned };
  delete pinned[stage];
  if (stage !== rootStage(plan)) {
    const sowing = plan.sowIndoors ?? plan.sowDirect;
    delete plan[stage];
    const when =
      stage === 'plantOut' && sowing
        ? plantOutWindow(choice, sowing, frost)
        : modelled(stage, plan, choice, frost);
    if (when) plan[stage] = when;
  }
  return withRest(planting, ctx, base, { plan, pinned }, stage);
}

/**
 * Finishes a plan in which one stage was moved. A pinned date that hangs on a start goes back with it
 * by as much as if it had been done that late. All that is not pinned is where the engine puts it.
 */
function withRest(
  planting: Scheduled,
  ctx: ScheduleContext,
  { plan: old, pinned: oldPins, choice, frost }: Base,
  moved: StoredPlan,
  stage: StageKey,
): StoredPlan {
  const plan = { ...moved.plan };
  const pinned = { ...moved.pinned };
  const starts = startsOf(reflow({ ...planting, plan, pinned }, ctx));
  const [before, now] = [lateBy(old, starts, choice, frost), lateBy(plan, starts, choice, frost)];
  for (const s of STAGES) {
    if (!isPutBack(s) || pinned[s] === undefined || planting.actual[s]) continue;
    const own = old[s];
    if (own && s !== stage) plan[s] = move(own, Math.max(0, before[s] - (oldPins[s] ?? 0)));
    pinned[s] = now[s];
  }

  const root = rootStage(plan);
  const onTime = { ...ctx, frost, today: root ? (plan[root] as DateWindow).from : ctx.today };
  const { methodId } = planting;
  const due = reflow({ methodId, plan, pinned, actual: {} }, onTime);
  for (const s of STAGES) if (plan[s] && due[s] && pinned[s] === undefined) plan[s] = due[s];
  return { plan, pinned };
}

/** The window to plan so that `plantOutAfter` gives `when`. */
function plantOutFor(
  when: DateWindow,
  plan: Plan,
  sown: DateWindow | undefined,
  method: CropMethod,
): DateWindow {
  const planned = plan.sowIndoors ?? plan.sowDirect;
  if (!planned || !sown) return when;
  const delay = daysBetween(planned.from, sown.from);
  if (delay <= 0 || when.from >= addDays(sown.from, plantingAgeDays(method))) return when;
  // They go out younger than usual, so plan for that age.
  const from = addDays(when.from, -delay);
  const length = daysBetween(when.from, when.to);
  return { from, to: length < PLANTING_DAYS ? addDays(from, length) : when.to };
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
