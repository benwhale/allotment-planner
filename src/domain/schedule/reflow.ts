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
  clearingAfter,
  firstFrostAfter,
  frostOr,
  harvestPlan,
  lastStartDate,
  midpoint,
  PLANTING_DAYS,
  type Plan,
  planFrom,
  plantingAgeDays,
  prickOutWindow,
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

const move = (w: DateWindow, days: number): DateWindow => ({
  from: addDays(w.from, days),
  to: addDays(w.to, days),
});

/**
 * Where a planned window ends up. One that came from the model (`before`) goes where the model now
 * puts it, and narrows as dates become known. One that the user chose is only moved, by `days`.
 */
function follow(
  planned: DateWindow,
  before: DateWindow | undefined,
  now: DateWindow | undefined,
  days: number,
): DateWindow {
  return !now || isOwn(planned, before) ? move(planned, days) : now;
}

/** Whether the user chose a window, rather than taking the one that the model gives. */
const isOwn = (planned: DateWindow, model: DateWindow | undefined): boolean =>
  !model || planned.from !== model.from || planned.to !== model.to;

const endingBy = (w: DateWindow, limit: DateWindow): DateWindow => ({
  from: earlier(w.from, limit.from),
  to: earlier(w.to, limit.to),
});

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
 * When planting out falls due after a sowing: on the planned day, or once the plants are old enough
 * when that is later. Old enough is the usual age, or the age that the plan has them go out at if
 * that is less. Sowing early does not bring it forward, because the plan may be waiting for the
 * frost to pass or for a bed to come free.
 */
function plantOutAfter(plan: Plan, sown: DateWindow | undefined, method: CropMethod): DateWindow {
  const out = plan.plantOut as DateWindow;
  const planned = plan.sowIndoors ?? plan.sowDirect;
  if (!planned || !sown) return out;
  const plannedAge = Math.max(0, daysBetween(planned.from, out.from));
  const ready = addDays(sown.from, Math.min(plantingAgeDays(method), plannedAge));
  if (ready <= out.from) return out;
  const least = Math.min(PLANTING_DAYS, daysBetween(out.from, out.to));
  return { from: ready, to: later(out.to, addDays(ready, least)) };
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

/** When a planting is first picked, or dug in, if it is started on these dates. */
function harvestFrom(choice: CropChoice, starts: Plan, frost: FrostDates): ISODate | undefined {
  const outcome = harvestPlan(choice, startsOf(starts), frost);
  return (outcome.firstHarvest ?? outcome.clear)?.from;
}

/**
 * Days that late starts put the harvest back: against the same planting with each start done on the
 * nearest day that was planned for it, so nothing is late while its window is still open.
 */
function lateness(plan: Plan, starts: Plan, choice: CropChoice, frost: FrostDates): number {
  const day = (date: ISODate): DateWindow => ({ from: date, to: date });
  const real: Plan = {};
  const nearest: Plan = {};
  const sowing = plan.sowIndoors ? 'sowIndoors' : plan.sowDirect ? 'sowDirect' : null;
  const sown = sowing && starts[sowing];
  if (sowing && sown) {
    real[sowing] = day(sown.from);
    nearest[sowing] = day(nearestIn(plan[sowing] as DateWindow, sown.from));
  }
  if (plan.plantOut && starts.plantOut) {
    const { from } = starts.plantOut;
    const due = plantOutAfter(plan, sowing ? real[sowing] : undefined, choice.method);
    const onTime = plantOutAfter(plan, sowing ? nearest[sowing] : undefined, choice.method);
    const wasted = daysBetween(onTime.from, due.from);
    real.plantOut = day(from);
    nearest.plantOut = day(
      nearestIn({ from: plan.plantOut.from, to: onTime.to }, addDays(from, -wasted)),
    );
  }
  const [a, b] = [harvestFrom(choice, nearest, frost), harvestFrom(choice, real, frost)];
  return a && b ? daysBetween(a, b) : 0;
}

/** Days that each stage is put back by what happened before it, for a window the user chose. */
type Moved = Partial<Record<StageKey, number>>;

/** Works out every stage's dates from the plan and what has happened so far. */
export function expectationOf(planting: Scheduled, ctx: ScheduleContext): Expectation {
  return workOut(planting, ctx).expectation;
}

function workOut(
  planting: Scheduled,
  ctx: ScheduleContext,
): { expectation: Expectation; moved: Moved } {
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
  const moved: Moved = {};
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
  const sowing = plan.sowIndoors ? 'sowIndoors' : plan.sowDirect ? 'sowDirect' : null;
  if (sowing) settle(sowing, plan[sowing] as DateWindow, true);
  const sown = sowing ? expected[sowing] : undefined;
  if (plan.prickOut) {
    const [before, now] = [plan.sowIndoors, sown].map((w) => w && prickOutWindow(w));
    const days = plan.sowIndoors && sown ? Math.max(0, missedBy(plan.sowIndoors, sown)) : 0;
    moved.prickOut = days;
    settle('prickOut', follow(plan.prickOut, before, now, days), false);
  }

  // Planting out.
  let isAssumedPlanted = false;
  if (plan.plantOut) {
    let when = plantOutAfter(plan, sown, choice.method);
    if (plan.hardenOff) {
      const full = hardenOffDays(choice);
      const days = daysBetween(plan.plantOut.from, when.from);
      const due = follow(plan.hardenOff, move(plan.plantOut, -full), move(when, -full), days);
      settle('hardenOff', due, false);
      if (actual.hardenOff) {
        // A late start on hardening off does not make it any shorter, unless that was the plan.
        const ready = addDays(actual.hardenOff, Math.min(full, leadOf(plan)));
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

  // Harvest.
  const before = harvestPlan(choice, startsOf(plan), frost);
  const now = harvestPlan(choice, startsOf(expected), frost);
  const startsLate = lateness(plan, expected, choice, frost);
  let days = startsLate;
  /** The engine's own window follows the engine. One that the user chose is only ever put back. */
  const carry = (stage: StageKey, was: DateWindow | undefined, will: DateWindow | undefined) => {
    const planned = plan[stage] as DateWindow;
    if (!will || isOwn(planned, was)) days = Math.max(0, days);
    moved[stage] = Math.max(0, days);
    return follow(planned, was, will, days);
  };
  if (plan.firstHarvest) {
    const when = carry('firstHarvest', before.firstHarvest, now.firstHarvest);
    settle('firstHarvest', when, false);
    days += missedBy(when, expected.firstHarvest as DateWindow);
  }
  if (plan.lastHarvest) {
    const lastAfter = (starts: Plan, first: DateWindow | undefined) =>
      harvestPlan(choice, startsOf(starts), frost, first).lastHarvest;
    let when = carry(
      'lastHarvest',
      lastAfter(plan, plan.firstHarvest),
      lastAfter(expected, expected.firstHarvest),
    );
    const end = days > 0 ? frostThatEnds(choice, expected, frost) : null;
    if (end) {
      // Being late does not buy a tender crop any time after the frost, nor put back clearing it.
      const { from, to } = plan.lastHarvest;
      when = { from: later(from, earlier(when.from, end)), to: later(to, earlier(when.to, end)) };
      days = Math.min(days, Math.max(0, daysBetween(to, end)));
    }
    const first = expected.firstHarvest?.from ?? when.from;
    when = { from: later(when.from, first), to: later(when.to, first) };
    settle('lastHarvest', when, false);
    days += missedBy(when, expected.lastHarvest as DateWindow);
  }
  if (plan.clear) {
    const [was, will] = plan.lastHarvest
      ? [clearingAfter(plan.lastHarvest), clearingAfter(expected.lastHarvest as DateWindow)]
      : [before.clear, now.clear];
    settle('clear', carry('clear', was, will), false);
    // Whoever wants the bed back sooner has to have picked what there is by then.
    for (const stage of ['firstHarvest', 'lastHarvest'] as const) {
      if (actual[stage] || !due[stage] || !isOwn(plan.clear, was)) continue;
      due[stage] = endingBy(due[stage], due.clear as DateWindow);
      expected[stage] = endingBy(expected[stage] as DateWindow, expected.clear as DateWindow);
    }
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

  const expectation: Expectation = {
    stages,
    get: (stage) => stages.find((s) => s.stage === stage),
    next: stages.find((s) => s.state === 'next') ?? null,
    driftDays: actual.firstHarvest
      ? plan.firstHarvest
        ? missedBy(plan.firstHarvest, expected.firstHarvest as DateWindow)
        : 0
      : startsLate,
    lapsed: isLapsed,
    established: root === null,
  };
  return { expectation, moved };
}

/** The frost that ends a tender crop. Null for one that frost does not end. */
function frostThatEnds(choice: CropChoice, starts: Plan, frost: FrostDates): ISODate | null {
  const ground = (starts.plantOut ?? starts.sowDirect)?.from;
  const isTender = withVariety(choice.crop, choice.variety).hardiness === 'tender';
  return isTender && ground ? firstFrostAfter(ground, frost) : null;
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
  if (planned === null) return endingOn(null);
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
 *
 * Hardening off that starts later puts planting out back, so that the plants get their full time.
 * Started earlier, it just gives them longer: the day for planting out stays.
 */
export function editWindow(
  planting: Scheduled,
  stage: StageKey,
  when: DateWindow,
  ctx: ScheduleContext,
): Plan {
  const { plan: old, choice } = basePlan(planting, ctx);
  const frost = frostOr(ctx.frost, ctx.today);
  if (stage === firstStage(choice.method) && !rootStage(planting.actual)) {
    return planFrom(choice, when, frost);
  }
  const { expectation: e, moved } = workOut(planting, ctx);
  const change: Change = {
    planting,
    stage,
    when,
    choice,
    frost,
    sown: (e.get('sowIndoors') ?? e.get('sowDirect'))?.expected,
    days: moved[stage] ?? 0,
    end: stage === 'lastHarvest' ? frostThatEnds(choice, reflow(planting, ctx), frost) : null,
  };
  let aim = when;
  let plan = withStageAt(old, aim, change);
  // Stages also keep in order with one another. Correct for that as far as it goes.
  for (let tries = 0; tries < 3; tries++) {
    const due = expectationOf({ ...planting, plan }, ctx).get(stage)?.due;
    if (!due || (due.from === when.from && due.to === when.to)) break;
    const [from, to] = [
      addDays(aim.from, daysBetween(due.from, when.from)),
      addDays(aim.to, daysBetween(due.to, when.to)),
    ].sort() as [ISODate, ISODate];
    aim = { from, to };
    plan = withStageAt(old, aim, change);
  }
  return plan;
}

interface Change {
  planting: Scheduled;
  stage: StageKey;
  /** When the user wants it. */
  when: DateWindow;
  choice: CropChoice;
  frost: FrostDates;
  sown: DateWindow | undefined;
  /** Days that what has happened so far puts this stage back. */
  days: number;
  /** Being late does not move the stage past this day. */
  end: ISODate | null;
}

/** The plan that has a stage due at `aim`, with the stages that depend on it moved to suit. */
function withStageAt(old: Plan, aim: DateWindow, change: Change): Plan {
  const { planting, stage, when, choice, frost, sown, days: late, end } = change;
  const { actual } = planting;
  const plan: Plan = { ...old };
  const full = hardenOffDays(choice);
  if (stage === 'plantOut') {
    plan.plantOut = plantOutFor(aim, old, sown, choice.method);
    if (old.hardenOff) {
      const lead = Math.min(leadOf(old), full);
      const left = actual.hardenOff ? daysBetween(actual.hardenOff, when.from) : lead;
      plan.hardenOff = move(plan.plantOut, -Math.max(0, Math.min(lead, left)));
    }
  } else if (stage === 'hardenOff' && old.plantOut) {
    const out = plantOutAfter(old, sown, choice.method);
    const ready = move(aim, full);
    if (ready.from > out.from) {
      plan.plantOut = plantOutFor(ready, old, sown, choice.method);
      plan.hardenOff = move(plan.plantOut, -full);
    } else {
      plan.hardenOff = move(aim, daysBetween(out.from, old.plantOut.from));
    }
  } else {
    const unmoved = (date: ISODate) => (end && date > end ? date : addDays(date, -late));
    plan[stage] = { from: unmoved(aim.from), to: unmoved(aim.to) };
  }
  const outcome = (p: Plan, first?: DateWindow) => harvestPlan(choice, startsOf(p), frost, first);
  const after = STAGES.indexOf(stage);
  const isAfter = (s: StageKey) => STAGES.indexOf(s) > after;
  let days = 0;
  if (old.firstHarvest && plan.firstHarvest) {
    if (isAfter('firstHarvest')) {
      const [a, b] = [outcome(old).firstHarvest, outcome(plan).firstHarvest];
      plan.firstHarvest = follow(old.firstHarvest, a, b, a && b ? daysBetween(a.from, b.from) : 0);
    }
    days = daysBetween(old.firstHarvest.from, plan.firstHarvest.from);
  }
  if (old.lastHarvest && plan.lastHarvest) {
    if (isAfter('lastHarvest')) {
      const [a, b] = [outcome(old, old.firstHarvest), outcome(plan, plan.firstHarvest)];
      plan.lastHarvest = follow(old.lastHarvest, a.lastHarvest, b.lastHarvest, days);
    }
    days = daysBetween(old.lastHarvest.to, plan.lastHarvest.to);
  }
  if (old.clear && isAfter('clear')) {
    const [a, b] = plan.lastHarvest
      ? [old.lastHarvest, plan.lastHarvest].map((w) => w && clearingAfter(w))
      : [outcome(old).clear, outcome(plan).clear];
    plan.clear = follow(old.clear, a, b, a && b ? daysBetween(a.to, b.to) : days);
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
