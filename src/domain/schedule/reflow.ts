/**
 * What to expect of a planting now, given its plan and what has actually happened. Nothing here is
 * stored: `Planting.plan` stays what the user planned, so a corrected or undone log puts every
 * later date right again.
 */
import { addDays, daysBetween, inYearlyWindow } from '../dates';
import type {
  Crop,
  CropMethod,
  DateWindow,
  FrostDates,
  Harvest,
  ISODate,
  Planting,
  PlantingStatus,
  StageKey,
  Variety,
} from '../types';
import { earlier, later } from './anchors';
import {
  type CropChoice,
  canLiftAll,
  firstStage,
  hardenOffDays,
  isLifted,
  isPerennial,
  methodOf,
  perennialSeasons,
  rootStage,
  STAGES,
  withVariety,
} from './crop';
import {
  frostOr,
  harvestPlan,
  lastStartDate,
  midpoint,
  type Plan,
  planFrom,
  seasonOf,
} from './resolve';

/**
 * A planting with its harvest log folded in, because logging a harvest does not itself write
 * `actual.firstHarvest`. Use it before asking anything here about a planting that has a log.
 */
export function withHarvests<P extends Pick<Planting, 'id' | 'actual'>>(
  planting: P,
  harvests: readonly Pick<Harvest, 'plantingId' | 'date'>[],
): P {
  const dates = harvests.filter((h) => h.plantingId === planting.id).map((h) => h.date);
  const first = [...dates, ...(planting.actual.firstHarvest ? [planting.actual.firstHarvest] : [])]
    .sort()
    .at(0);
  return first && first !== planting.actual.firstHarvest
    ? { ...planting, actual: { ...planting.actual, firstHarvest: first } }
    : planting;
}

/** The parts of a planting that dates depend on. */
export type Scheduled = Pick<Planting, 'plan' | 'actual' | 'failed' | 'methodId'>;

export interface ScheduleContext {
  crop: Crop;
  variety?: Variety | undefined;
  /** The plot's frost dates, moved with `frostUnderCover` when the bed is covered. */
  frost?: FrostDates | undefined;
  today: ISODate;
}

export type StageState =
  | 'done'
  | 'skipped' // not logged, but a later stage was, or so long ago that it must have happened
  | 'next'
  | 'later';

export interface StageExpectation {
  stage: StageKey;
  state: StageState;
  /** When it is due: the plan, moved by what happened before it. In the past when overdue. */
  due: DateWindow;
  /** When it will really be. Never in the past for a sowing or planting still to do. */
  expected: DateWindow;
}

export interface Expectation {
  /** In order. Only the stages that this planting has. */
  stages: StageExpectation[];
  get(stage: StageKey): StageExpectation | undefined;
  /** The next stage to do. Null when finished, failed or lapsed. */
  next: StageExpectation | null;
  /** Days that the first harvest has moved against the plan. Positive = later. */
  driftDays: number;
  /** It was never started, and it is now too late in the season to start it. */
  lapsed: boolean;
  /** It was already in the ground when it was added, so there is nothing to start. */
  established: boolean;
}

/** Days after its window that an unlogged sowing is still taken to be just late. */
const LATE_START_DAYS = 21;

/** Days after which plants that were raised are taken to be in their bed, logged or not. */
const LONG_PLANTED_DAYS = 45;
/** Plants that finished hardening off late still get about a week in which to be planted. */
const PLANTING_DAYS = 7;

const move = (w: DateWindow, days: number): DateWindow => ({
  from: addDays(w.from, days),
  to: addDays(w.to, days),
});

/** Moves a window by as much as each end of `after` differs from `before`. */
function moveBy(w: DateWindow, before?: DateWindow, after?: DateWindow): DateWindow {
  if (!before || !after) return w;
  const moved = {
    from: addDays(w.from, daysBetween(before.from, after.from)),
    to: addDays(w.to, daysBetween(before.to, after.to)),
  };
  if (moved.from <= moved.to) return moved;
  // What is known narrowed it to nothing.
  const middle = midpoint({ from: moved.to, to: moved.from });
  return { from: middle, to: middle };
}

/** The day of a window that comes nearest to a date. */
const nearestIn = (w: DateWindow, date: ISODate): ISODate => earlier(later(date, w.from), w.to);

/** How far a date landed outside the window planned for it. */
function missedBy(plan: DateWindow, expected: DateWindow): number {
  if (expected.from > plan.to) return daysBetween(plan.to, expected.from);
  if (expected.to < plan.from) return daysBetween(plan.from, expected.to);
  return 0;
}

export function choiceOf(planting: Pick<Planting, 'methodId'>, ctx: ScheduleContext): CropChoice {
  return { crop: ctx.crop, variety: ctx.variety, method: methodOf(ctx.crop, planting.methodId) };
}

/**
 * The plan to measure against, and the way of growing it. Usually the stored ones; when what
 * happened was started in a way the plan does not have, the rest is worked out from that.
 */
function basePlan(planting: Scheduled, ctx: ScheduleContext): { plan: Plan; choice: CropChoice } {
  const { plan, actual } = planting;
  const started = rootStage(actual);
  const choice = choiceOf(planting, ctx);
  if (!started || plan[started]) return { plan, choice };
  const date = actual[started] as ISODate;
  const planned = rootStage(plan);
  const known = ctx.crop.methods.find((m) => firstStage(m) === started);
  const method: CropMethod =
    firstStage(choice.method) === started
      ? choice.method
      : (known ?? { id: idFor(started), label: '', anchor: 'fixed', frostShift: 'none' });
  const real = { ...choice, method };
  const fresh = planFrom(real, { from: date, to: date }, frostOr(ctx.frost, ctx.today));
  // Nothing was planned before it, so what the plan does say was meant for this start.
  return { plan: planned === null ? { ...fresh, ...plan } : fresh, choice: real };
}

/** The part of a plan that is up to the grower. The rest follows from it. */
const startsOf = ({ sowIndoors, sowDirect, plantOut }: Plan): Plan => ({
  ...(sowIndoors && { sowIndoors }),
  ...(sowDirect && { sowDirect }),
  ...(plantOut && { plantOut }),
});

const idFor = (stage: 'sowIndoors' | 'sowDirect' | 'plantOut'): CropMethod['id'] =>
  ({ sowIndoors: 'indoor-sow', sowDirect: 'direct-sow', plantOut: 'plants' })[
    stage
  ] as CropMethod['id'];

/**
 * Days that a late sowing puts planting out back. An early one brings it forward only for a hardy
 * crop, because the others wait for the frost.
 */
function carriedDays(plan: Plan, sown: DateWindow | undefined, choice: CropChoice): number {
  const planned = plan.sowIndoors ?? plan.sowDirect;
  if (!planned || !sown) return 0;
  const missed = missedBy(planned, sown);
  const { hardiness } = withVariety(choice.crop, choice.variety);
  return hardiness === 'hardy' ? missed : Math.max(0, missed);
}

/** Works out every stage's dates from the plan and what has happened so far. */
export function expectationOf(planting: Scheduled, ctx: ScheduleContext): Expectation {
  const { actual } = planting;
  const { crop, today } = ctx;
  const { plan, choice } = basePlan(planting, ctx);
  const root = rootStage(plan) ?? rootStage(actual);
  const frost = frostOr(ctx.frost, today);

  const order = STAGES.filter((s) => plan[s] || actual[s]);
  const lastDone = order.reduce((n, s, i) => (actual[s] ? i : n), -1);
  const isPassed = (stage: StageKey) => !actual[stage] && order.indexOf(stage) < lastDone;

  const rootPlan = root ? plan[root] : undefined;
  const isLapsed =
    root !== null &&
    rootPlan !== undefined &&
    lastDone < 0 &&
    !planting.failed &&
    today > lastUsefulStart(choice, rootPlan, root, frost);

  const due: Plan = {};
  const expected: Plan = {};
  const settle = (stage: StageKey, when: DateWindow, waits: boolean) => {
    due[stage] = when;
    const date = actual[stage];
    if (date) {
      expected[stage] = { from: date, to: date };
    } else if (isPassed(stage)) {
      const next = order.slice(order.indexOf(stage) + 1).find((s) => actual[s]) as StageKey;
      const limit = actual[next] as ISODate;
      expected[stage] = { from: earlier(when.from, limit), to: earlier(when.to, limit) };
    } else if (waits && !isLapsed && !planting.failed) {
      expected[stage] = { from: later(when.from, today), to: later(when.to, today) };
    } else {
      expected[stage] = when;
    }
  };

  // Sowing.
  const sown = plan.sowIndoors ? 'sowIndoors' : plan.sowDirect ? 'sowDirect' : null;
  if (sown && plan[sown]) settle(sown, plan[sown], true);
  if (plan.prickOut) {
    settle('prickOut', moveBy(plan.prickOut, plan.sowIndoors, expected.sowIndoors), false);
  }

  // Planting out.
  const carried = carriedDays(plan, sown ? expected[sown] : undefined, choice);
  let isAssumedPlanted = false;
  if (plan.plantOut) {
    let when = move(plan.plantOut, carried);
    if (plan.hardenOff) {
      settle('hardenOff', move(plan.hardenOff, carried), false);
      if (actual.hardenOff) {
        // A late start on hardening off does not make it any shorter, unless that was the plan.
        const lead = Math.min(hardenOffDays(choice), leadOf(plan));
        const ready = addDays(actual.hardenOff, lead);
        if (ready > when.from) {
          when = { from: ready, to: later(when.to, addDays(ready, PLANTING_DAYS)) };
        }
      }
    }
    isAssumedPlanted =
      !actual.plantOut &&
      !planting.failed &&
      lastDone >= 0 &&
      today > addDays(when.to, LONG_PLANTED_DAYS);
    settle('plantOut', when, !isAssumedPlanted);
  }

  // Harvest. The plan is moved by the difference between what its own starts would give and what
  // the real ones do, so that a harvest window the user chose keeps what they meant by it.
  const before = harvestPlan(choice, startsOf(plan), frost);
  const now = harvestPlan(choice, startsOf(expected), frost);
  if (plan.firstHarvest) {
    settle('firstHarvest', moveBy(plan.firstHarvest, before.firstHarvest, now.firstHarvest), false);
  }
  if (plan.lastHarvest) {
    const lastFrom = (starts: Plan, first: DateWindow | undefined) =>
      harvestPlan(choice, startsOf(starts), frost, first).lastHarvest;
    const when = moveBy(
      plan.lastHarvest,
      lastFrom(plan, plan.firstHarvest),
      lastFrom(expected, expected.firstHarvest),
    );
    const first = expected.firstHarvest?.from ?? when.from;
    settle('lastHarvest', { from: later(when.from, first), to: later(when.to, first) }, false);
  }
  if (plan.clear) {
    const when = plan.lastHarvest
      ? moveBy(plan.clear, plan.lastHarvest, expected.lastHarvest)
      : moveBy(plan.clear, before.clear, now.clear);
    settle('clear', when, false);
  }
  // Things that happened without being planned.
  for (const stage of order) {
    const date = actual[stage];
    if (!due[stage] && date) settle(stage, { from: date, to: date }, false);
  }

  let hasNext = false;
  const isOver = Boolean(planting.failed || isLapsed || actual.clear || isFinished(planting, crop));
  const stages = order.flatMap((stage, i): StageExpectation[] => {
    const [d, e] = [due[stage], expected[stage]];
    if (!d || !e) return [];
    let state: StageState = 'later';
    if (actual[stage]) state = 'done';
    else if (isPassed(stage) || isOvertaken(stage, order[i + 1])) state = 'skipped';
    else if (!hasNext && !isOver) {
      state = 'next';
      hasNext = true;
    }
    return [{ stage, state, due: d, expected: e }];
  });

  function isOvertaken(stage: StageKey, following: StageKey | undefined): boolean {
    if (isAssumedPlanted && order.indexOf(stage) <= order.indexOf('plantOut')) return true;
    // Pricking out is a nicety: once hardening off is due, stop asking for it.
    const next = following && due[following];
    return stage === 'prickOut' && next !== undefined && next.from <= today;
  }

  return {
    stages,
    get: (stage) => stages.find((s) => s.stage === stage),
    next: stages.find((s) => s.state === 'next') ?? null,
    driftDays: driftOf(),
    lapsed: isLapsed,
    established: root === null,
  };

  /**
   * Days between the harvest to expect and the one that the nearest planned dates would have given.
   * Nothing is late while its window is still open.
   */
  function driftOf(): number {
    if (actual.firstHarvest) {
      const planned = planting.plan.firstHarvest;
      return planned ? missedBy(planned, expected.firstHarvest as DateWindow) : 0;
    }
    const real: Plan = {};
    const nearest: Plan = {};
    for (const stage of ['sowIndoors', 'sowDirect', 'plantOut'] as const) {
      const [planned, when] = [plan[stage], expected[stage]];
      if (!planned || !when) continue;
      const day = when.from;
      const near = nearestIn(planned, stage === 'plantOut' ? addDays(day, -carried) : day);
      real[stage] = { from: day, to: day };
      nearest[stage] = { from: near, to: near };
    }
    const [a, b] = [nearest, real].map((starts) => {
      const outcome = harvestPlan(choice, starts, frost);
      return outcome.firstHarvest ?? outcome.clear;
    });
    return a && b ? daysBetween(a.from, b.from) : 0;
  }
}

/** The days of hardening off that a plan leaves before planting out. */
const leadOf = ({ hardenOff, plantOut }: Plan): number =>
  hardenOff && plantOut ? Math.max(0, daysBetween(hardenOff.from, plantOut.from)) : 0;

/** The last day on which an unlogged start is late rather than missed. */
function lastUsefulStart(
  choice: CropChoice,
  planned: DateWindow,
  root: StageKey,
  frost: FrostDates,
): ISODate {
  const grace = addDays(planned.to, LATE_START_DAYS);
  if (firstStage(choice.method) !== root) return grace;
  return later(grace, lastStartDate(choice, frost, seasonOf(choice, frost, planned.from)));
}

/** Every stage's expected window (03 §5.5 `reflow`): actual dates move everything after them. */
export function reflow(planting: Scheduled, ctx: ScheduleContext): Plan {
  return Object.fromEntries(
    expectationOf(planting, ctx).stages.map((s) => [s.stage, s.expected]),
  ) as Plan;
}

/** The last of it has been picked, and nothing is left standing. */
function isFinished({ actual }: Pick<Planting, 'actual'>, crop: Crop | undefined): boolean {
  return Boolean(actual.lastHarvest && crop && isLifted(crop));
}

/**
 * How far along a planting is, from what was logged. Pass the crop to tell a lifted crop, whose
 * last harvest clears the ground, and a perennial, which only crops in its season.
 */
export function statusOf(
  planting: Pick<Planting, 'plan' | 'actual' | 'failed'>,
  today: ISODate,
  crop?: Crop,
  variety?: Variety,
): PlantingStatus {
  const { actual } = planting;
  const did = (stage: StageKey) => {
    const date = actual[stage];
    return date !== undefined && date <= today;
  };
  if (planting.failed) return 'failed';
  if (did('clear') || (did('lastHarvest') && isFinished(planting, crop))) return 'cleared';
  const isGrowing =
    did('plantOut') || did('firstHarvest') || (!rootStage(planting.plan) && !rootStage(actual));
  if (crop && isPerennial(crop) && isGrowing) {
    const inSeason = perennialSeasons(crop, variety).some((w) => inYearlyWindow(today, w));
    return did('firstHarvest') && inSeason ? 'harvesting' : 'planted-out';
  }
  if (did('firstHarvest') || did('lastHarvest')) return 'harvesting';
  if (isGrowing) return 'planted-out';
  if (did('hardenOff')) return 'hardening';
  if (did('prickOut')) return 'pricked-out';
  return did('sowIndoors') || did('sowDirect') ? 'sown' : 'planned';
}

export interface GroundPeriod {
  /** Null when it was already there before the app was used. */
  from: ISODate | null;
  /** The first day that the ground is likely to be free. Null for a crop that stays. */
  until: ISODate | null;
  /** The day it could be free if the space were wanted for something else. Null as for `until`. */
  soonest: ISODate | null;
}

/**
 * When a planting takes up room in its bed. Null when it never did: still unplanted when it
 * failed or lapsed.
 */
export function groundPeriod(planting: Scheduled, ctx: ScheduleContext): GroundPeriod | null {
  const e = expectationOf(planting, ctx);
  const { actual } = planting;
  const inGround = e.get('plantOut') ?? e.get('sowDirect');
  const isIn =
    e.established || Boolean(inGround && inGround.state !== 'next' && inGround.state !== 'later');
  if ((planting.failed || e.lapsed) && !isIn) return null;

  const from = inGround?.expected.from ?? null;
  const endingOn = (date: ISODate | null): GroundPeriod => ({ from, until: date, soonest: date });
  if (actual.clear) return endingOn(actual.clear);
  if (actual.lastHarvest && isLifted(ctx.crop)) return endingOn(actual.lastHarvest);
  const clearing = e.get('clear')?.expected;
  const planned = clearing ? midpoint(clearing) : null;
  if (planting.failed) return endingOn(planned ? earlier(planned, ctx.today) : ctx.today);
  if (isPerennial(ctx.crop) || planned === null) return endingOn(null);
  // Nobody has said it is gone, so it is still there.
  const free = (date: ISODate) => (isIn ? later(date, addDays(ctx.today, 1)) : date);
  return {
    from,
    until: free(planned),
    soonest: free(earlier(planned, couldEnd(e, ctx.crop) ?? planned)),
  };
}

/** When most of a crop has been had, so that few would mind it making way for the next. */
function couldEnd(e: Expectation, crop: Crop): ISODate | null {
  const [first, last] = [e.get('firstHarvest')?.expected, e.get('lastHarvest')?.expected];
  if (!first || !last) return e.get('clear')?.expected.from ?? null;
  const ready = midpoint(first);
  // Roots, leeks and potatoes can all be lifted together. Beans have to be picked as they come.
  return canLiftAll(crop)
    ? addDays(ready, 7)
    : addDays(ready, Math.round(daysBetween(ready, midpoint(last)) * 0.6));
}

/**
 * The plan to store so that `stage` is due in `when`. Moving a start that has not happened plans
 * the rest afresh, with its waits for the frost. After that, moving one stage carries the ones that
 * depend on it. For a stage that has happened, change its date with `logStage` instead.
 */
export function editWindow(
  planting: Scheduled,
  stage: StageKey,
  when: DateWindow,
  ctx: ScheduleContext,
): Plan {
  const { plan: old, choice } = basePlan(planting, ctx);
  const { actual } = planting;
  const frost = frostOr(ctx.frost, ctx.today);
  if (stage === firstStage(choice.method) && !rootStage(actual)) {
    return planFrom(choice, when, frost);
  }
  const e = expectationOf(planting, ctx);
  const seen = e.get(stage)?.due;
  const was = old[stage];
  if (!was || !seen) return { ...old, [stage]: when };

  // Take off the shift that `expectationOf` puts on, so that it comes out at `when`. Planting out
  // is only shifted by a late sowing: hardening off is changed to suit it below.
  const sown = (e.get('sowIndoors') ?? e.get('sowDirect'))?.expected;
  const carried = carriedDays(old, sown, choice);
  const [byFrom, byTo] =
    stage === 'plantOut'
      ? [carried, carried]
      : [daysBetween(was.from, seen.from), daysBetween(was.to, seen.to)];
  const ends = [addDays(when.from, -byFrom), addDays(when.to, -byTo)].sort() as [ISODate, ISODate];
  const plan: Plan = { ...old, [stage]: { from: ends[0], to: ends[1] } };

  if (plan.hardenOff && plan.plantOut) {
    if (stage === 'plantOut') {
      const lead = actual.hardenOff
        ? Math.min(leadOf(old), Math.max(0, daysBetween(actual.hardenOff, when.from)))
        : Math.min(leadOf(old), hardenOffDays(choice));
      plan.hardenOff = move(plan.plantOut, -lead);
    } else if (stage === 'hardenOff') {
      const ready = move(plan.hardenOff, hardenOffDays(choice));
      if (ready.from > plan.plantOut.from) plan.plantOut = ready;
    }
  }
  // What follows moves by as much as this moves it.
  const after = STAGES.indexOf(stage);
  const follows = (s: StageKey) => STAGES.indexOf(s) > after;
  const outcome = (p: Plan, first?: DateWindow) => harvestPlan(choice, startsOf(p), frost, first);
  if (follows('firstHarvest') && old.firstHarvest) {
    const [a, b] = [outcome(old).firstHarvest, outcome(plan).firstHarvest];
    plan.firstHarvest = moveBy(old.firstHarvest, a, b);
  }
  if (follows('lastHarvest') && old.lastHarvest) {
    const [a, b] = [outcome(old, old.firstHarvest), outcome(plan, plan.firstHarvest)];
    plan.lastHarvest = moveBy(old.lastHarvest, a.lastHarvest, b.lastHarvest);
  }
  if (follows('clear') && old.clear) {
    plan.clear = old.lastHarvest
      ? moveBy(old.clear, old.lastHarvest, plan.lastHarvest)
      : moveBy(old.clear, outcome(old).clear, outcome(plan).clear);
  }
  return plan;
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
