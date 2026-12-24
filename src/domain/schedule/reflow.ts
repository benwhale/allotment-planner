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
} from './crop';
import {
  clearingAfter,
  frostOr,
  harvestPlan,
  lastStartDate,
  midpoint,
  type Pins,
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
export type Scheduled = Pick<Planting, 'plan' | 'actual' | 'failed' | 'methodId'> & {
  pinned?: Pins | undefined;
};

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
  /** It was put there by the user, or waits there for a bed, and nothing has overtaken it. */
  pinned: boolean;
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

export const HARVEST_STAGES: readonly StageKey[] = ['firstHarvest', 'lastHarvest', 'clear'];

export const move = (w: DateWindow, days: number): DateWindow => ({
  from: addDays(w.from, days),
  to: addDays(w.to, days),
});

const day = (date: ISODate): DateWindow => ({ from: date, to: date });

export const notBefore = (w: DateWindow, limit: DateWindow): DateWindow => ({
  from: later(w.from, limit.from),
  to: later(w.to, limit.to),
});

const endingBy = (w: DateWindow, limit: DateWindow): DateWindow => ({
  from: earlier(w.from, limit.from),
  to: earlier(w.to, limit.to),
});

const latest = (...dates: (ISODate | undefined)[]): ISODate | undefined =>
  dates
    .filter((date) => date !== undefined)
    .sort()
    .at(-1);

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

export interface Base {
  plan: Plan;
  pinned: Pins;
  choice: CropChoice;
  frost: FrostDates;
}

/**
 * The plan to measure against, and the way of growing it. Usually the stored ones; when what
 * happened was started in a way the plan does not have, the rest is worked out from that.
 */
export function basePlan(planting: Scheduled, ctx: ScheduleContext): Base {
  const { plan, actual } = planting;
  const frost = frostOr(ctx.frost, ctx.today);
  // A plan with no start in it did not come from the engine, so all of it is the user's.
  const pinned: Pins = rootStage(plan)
    ? (planting.pinned ?? {})
    : Object.fromEntries(STAGES.filter((s) => plan[s]).map((s) => [s, 0]));
  const started = rootStage(actual);
  if (!started || plan[started]) {
    const choice = startedAs(choiceOf(planting, ctx), rootStage(plan));
    return { plan, pinned, choice, frost };
  }
  const choice = startedAs(choiceOf(planting, ctx), started);
  const fresh = planFrom(choice, day(actual[started] as ISODate), frost);
  const kept = HARVEST_STAGES.filter((s) => plan[s] && pinned[s] !== undefined);
  return {
    plan: { ...fresh, ...Object.fromEntries(kept.map((s) => [s, plan[s]])) },
    pinned: Object.fromEntries(kept.map((s) => [s, 0])),
    choice,
    frost,
  };
}

/** The same crop, grown in a way that begins with this stage, whatever way was planned. */
function startedAs(choice: CropChoice, stage: ReturnType<typeof rootStage>): CropChoice {
  if (!stage || firstStage(choice.method) === stage) return choice;
  const method: CropMethod = choice.crop.methods.find((m) => firstStage(m) === stage) ?? {
    id: idFor(stage),
    label: '',
    anchor: 'fixed',
    frostShift: 'none',
  };
  return { ...choice, method };
}

/** The part of a plan that is up to the grower. The rest follows from it. */
export const startsOf = ({ sowIndoors, sowDirect, plantOut }: Plan): Plan => ({
  ...(sowIndoors && { sowIndoors }),
  ...(sowDirect && { sowDirect }),
  ...(plantOut && { plantOut }),
});

/** What the engine gives for a stage that follows from the others in a plan. */
export function modelled(
  stage: StageKey,
  plan: Plan,
  choice: CropChoice,
  frost: FrostDates,
): DateWindow | undefined {
  const harvest = (first?: DateWindow) => harvestPlan(choice, startsOf(plan), frost, first);
  switch (stage) {
    case 'prickOut':
      return plan.sowIndoors && prickOutWindow(plan.sowIndoors);
    case 'hardenOff':
      return plan.plantOut && move(plan.plantOut, -hardenOffDays(choice));
    case 'firstHarvest':
      return harvest().firstHarvest;
    case 'lastHarvest':
      return harvest(plan.firstHarvest).lastHarvest;
    case 'clear':
      return plan.lastHarvest ? clearingAfter(plan.lastHarvest) : harvest().clear;
    default:
      return undefined;
  }
}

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
export function plantOutAfter(
  plan: Plan,
  sown: DateWindow | undefined,
  method: CropMethod,
): DateWindow {
  const out = plan.plantOut as DateWindow;
  const planned = plan.sowIndoors ?? plan.sowDirect;
  if (!planned || !sown) return out;
  const plannedAge = Math.max(0, daysBetween(planned.from, out.from));
  const ready = addDays(sown.from, Math.min(plantingAgeDays(method), plannedAge));
  if (ready <= out.from) return out;
  const least = Math.min(PLANTING_DAYS, daysBetween(out.from, out.to));
  return { from: ready, to: later(out.to, addDays(ready, least)) };
}

/** When a planting is first picked, or dug in, if it is started on these dates. */
function harvestFrom(choice: CropChoice, starts: Plan, frost: FrostDates): ISODate | undefined {
  const outcome = harvestPlan(choice, startsOf(starts), frost);
  return (outcome.firstHarvest ?? outcome.clear)?.from;
}

/**
 * The days on which a crop is started, and the nearest days that were planned for it, so that
 * nothing is late while its window is still open.
 */
function startDays(plan: Plan, starts: Plan, method: CropMethod): { real: Plan; planned: Plan } {
  const real: Plan = {};
  const planned: Plan = {};
  const sowing = plan.sowIndoors ? 'sowIndoors' : plan.sowDirect ? 'sowDirect' : null;
  const sown = sowing && starts[sowing];
  if (sowing && sown) {
    real[sowing] = day(sown.from);
    planned[sowing] = day(nearestIn(plan[sowing] as DateWindow, sown.from));
  }
  if (plan.plantOut && starts.plantOut) {
    const { from } = starts.plantOut;
    const due = plantOutAfter(plan, sowing ? real[sowing] : undefined, method);
    const onTime = plantOutAfter(plan, sowing ? planned[sowing] : undefined, method);
    const wasted = daysBetween(onTime.from, due.from);
    const open = { from: plan.plantOut.from, to: onTime.to };
    real.plantOut = day(from);
    planned.plantOut = day(nearestIn(open, addDays(from, -wasted)));
  }
  return { real, planned };
}

/** Days that these starts move the harvest from where the planned ones have it. */
function driftOf(plan: Plan, starts: Plan, choice: CropChoice, frost: FrostDates): number {
  const { real, planned } = startDays(plan, starts, choice.method);
  if (STAGES.every((s) => real[s]?.from === planned[s]?.from)) return 0;
  const [a, b] = [harvestFrom(choice, planned, frost), harvestFrom(choice, real, frost)];
  return a && b ? daysBetween(a, b) : 0;
}

/** Days that late starts cost the stages that hang on them. Early ones do not win any. */
export type Late = Record<'prickOut' | 'hardenOff' | 'firstHarvest', number>;

export const isPutBack = (stage: StageKey): stage is keyof Late =>
  stage === 'prickOut' || stage === 'hardenOff' || stage === 'firstHarvest';

/** `lateBy` for the stages that come before planting out. */
function lateIndoors(plan: Plan, starts: Plan, method: CropMethod): Omit<Late, 'firstHarvest'> {
  const { real, planned } = startDays(plan, starts, method);
  const behind = (stage: 'sowIndoors' | 'plantOut') => {
    const [a, b] = [planned[stage], real[stage]];
    return a && b ? Math.max(0, daysBetween(a.from, b.from)) : 0;
  };
  return { prickOut: behind('sowIndoors'), hardenOff: behind('plantOut') };
}

export const lateBy = (plan: Plan, starts: Plan, choice: CropChoice, frost: FrostDates): Late => ({
  ...lateIndoors(plan, starts, choice.method),
  firstHarvest: Math.max(0, driftOf(plan, starts, choice, frost)),
});

/** Works out every stage's dates from the plan and what has happened so far. */
export function expectationOf(planting: Scheduled, ctx: ScheduleContext): Expectation {
  const { actual } = planting;
  const { crop, today } = ctx;
  const { plan, pinned, choice, frost } = basePlan(planting, ctx);
  const root = rootStage(plan) ?? rootStage(actual);

  const order = STAGES.filter((s) => plan[s] || actual[s]);
  const lastDone = order.reduce((n, s, i) => (actual[s] ? i : n), -1);
  const isPassed = (stage: StageKey) => !actual[stage] && order.indexOf(stage) < lastDone;

  const rootPlan = root ? plan[root] : undefined;
  const isLapsed =
    root !== null &&
    rootPlan !== undefined &&
    lastDone < 0 &&
    !planting.failed &&
    today > lastUsefulStart(choice, rootPlan, frost);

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

  // From sowing to planting out.
  const sowing = plan.sowIndoors ? 'sowIndoors' : plan.sowDirect ? 'sowDirect' : null;
  if (sowing) settle(sowing, plan[sowing] as DateWindow, true);
  const sown = sowing ? expected[sowing] : undefined;
  let out = plan.plantOut && plantOutAfter(plan, sown, choice.method);

  // The harvest can only be late once planting out is settled, further down.
  const starts = { ...expected, ...(out && { plantOut: out }) };
  const late: Late = { ...lateIndoors(plan, starts, choice.method), firstHarvest: 0 };
  const overtaken = new Set<StageKey>();
  const isPinned = (stage: StageKey) => pinned[stage] !== undefined && !overtaken.has(stage);
  const ownDate = (stage: StageKey): DateWindow => {
    const more = isPutBack(stage) ? late[stage] - (pinned[stage] ?? 0) : 0;
    return move(plan[stage] as DateWindow, Math.max(0, more));
  };
  /** Where a stage is pinned, or else where the engine puts it, but in no case before `after`. */
  const placeOf = (stage: StageKey, now: Plan, after?: ISODate): DateWindow => {
    const own = ownDate(stage);
    if (after && own.to < after) overtaken.add(stage);
    const when = isPinned(stage) ? own : (modelled(stage, now, choice, frost) ?? own);
    return after ? notBefore(when, day(after)) : when;
  };

  if (plan.prickOut) settle('prickOut', placeOf('prickOut', expected, sown?.from), false);
  if (plan.hardenOff && out) {
    const full = hardenOffDays(choice);
    const planned = daysBetween(ownDate('hardenOff').from, out.from);
    // A pinned day gives way when it would leave the plants less than their full time.
    if (planned < full && !actual.hardenOff) overtaken.add('hardenOff');
    settle('hardenOff', placeOf('hardenOff', { plantOut: out }), false);
    if (actual.hardenOff) {
      // Starting late does not make it any shorter, unless it was planned to be short after that.
      const days = isPinned('hardenOff') ? Math.max(0, Math.min(full, planned)) : full;
      const ready = addDays(actual.hardenOff, days);
      if (ready > out.from) out = { from: ready, to: later(out.to, addDays(ready, PLANTING_DAYS)) };
    }
  }
  let isAssumedPlanted = false;
  if (out) {
    isAssumedPlanted =
      !actual.plantOut &&
      !planting.failed &&
      lastDone >= 0 &&
      today > addDays(out.to, LONG_PLANTED_DAYS);
    settle('plantOut', out, !isAssumedPlanted);
  }

  // Harvest and clearing.
  const drift = driftOf(plan, expected, choice, frost);
  late.firstHarvest = Math.max(0, drift);
  const ground = (expected.plantOut ?? expected.sowDirect)?.from;
  HARVEST_STAGES.forEach((stage, i) => {
    if (!plan[stage]) return;
    let after: ISODate | undefined;
    if (stage === 'lastHarvest') after = expected.firstHarvest?.from;
    if (stage === 'clear') after = latest(ground, actual.firstHarvest, actual.lastHarvest);
    const when = placeOf(stage, expected, after);
    settle(stage, when, false);
    if (!isPinned(stage)) return;
    // The user wants it over by then, so what comes before it is over by then too.
    for (const s of HARVEST_STAGES.slice(0, i)) {
      if (actual[s] || !due[s]) continue;
      due[s] = endingBy(due[s], when);
      expected[s] = endingBy(expected[s] as DateWindow, when);
    }
  });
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
    return [{ stage, state, due: d, expected: e, pinned: isPinned(stage) }];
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
    driftDays: actual.firstHarvest
      ? plan.firstHarvest
        ? missedBy(plan.firstHarvest, expected.firstHarvest as DateWindow)
        : 0
      : drift,
    lapsed: isLapsed,
    established: root === null,
  };
}

/** The last day on which an unlogged start is late rather than missed. */
function lastUsefulStart(choice: CropChoice, planned: DateWindow, frost: FrostDates): ISODate {
  const grace = addDays(planned.to, LATE_START_DAYS);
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
