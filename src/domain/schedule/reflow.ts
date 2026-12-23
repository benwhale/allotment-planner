/**
 * What to expect of a planting now, given its plan and what has actually happened. Nothing here is
 * stored: `Planting.plan` stays what the user planned, so a corrected or undone log puts every
 * later date right again.
 */
import { addDays, daysBetween, inYearlyWindow, yearOf } from '../dates';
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
  firstStage,
  harvestSeason,
  isLifted,
  isPerennial,
  methodOf,
  perennialSeasons,
  rootStage,
  STAGES,
  withVariety,
} from './crop';
import {
  firstFrostAfter,
  frostOr,
  harvestPlan,
  lastStartDate,
  maturityStage,
  type Plan,
  planFrom,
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

const move = (w: DateWindow, from: number, to = from): DateWindow => {
  const moved = { from: addDays(w.from, from), to: addDays(w.to, to) };
  if (moved.from <= moved.to) return moved;
  const middle = addDays(moved.to, Math.round(daysBetween(moved.to, moved.from) / 2));
  return { from: middle, to: middle };
};

/** Days after which plants that were raised are taken to be in their bed, logged or not. */
const LONG_PLANTED_DAYS = 45;

const heldUp = (late: number) => Math.round(Math.max(0, late) / 2);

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
 * The plan to measure against. Usually the stored one; when what happened was started in a way the
 * plan does not have, the rest is worked out from that.
 */
function basePlan(planting: Scheduled, ctx: ScheduleContext): Plan {
  const { plan, actual } = planting;
  const started = rootStage(actual);
  if (!started || plan[started]) return plan;
  const date = actual[started] as ISODate;
  const planned = rootStage(plan);
  const choice = choiceOf(planting, ctx);
  const known = ctx.crop.methods.find((m) => firstStage(m) === started);
  const method: CropMethod =
    firstStage(choice.method) === started
      ? choice.method
      : (known ?? { id: idFor(started), label: '', anchor: 'fixed', frostShift: 'none' });
  const fresh = planFrom(
    { ...choice, method },
    { from: date, to: date },
    frostOr(ctx.frost, ctx.today),
  );
  // Nothing was planned before it, so what the plan does say was meant for this start.
  return planned === null ? { ...fresh, ...plan } : fresh;
}

const idFor = (stage: 'sowIndoors' | 'sowDirect' | 'plantOut'): CropMethod['id'] =>
  ({ sowIndoors: 'indoor-sow', sowDirect: 'direct-sow', plantOut: 'plants' })[
    stage
  ] as CropMethod['id'];

/** Works out every stage's dates from the plan and what has happened so far. */
export function expectationOf(planting: Scheduled, ctx: ScheduleContext): Expectation {
  const { actual } = planting;
  const { crop, today } = ctx;
  const plan = basePlan(planting, ctx);
  const root = rootStage(plan) ?? rootStage(actual);
  const choice = choiceOf(planting, ctx);
  const frost = frostOr(ctx.frost, today);
  const hardiness = withVariety(crop, ctx.variety).hardiness;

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
  /** The days that a stage's expected dates differ from its planned ones, at each end. */
  const shiftOf = (stage: StageKey): [number, number] => {
    const [p, e] = [plan[stage], expected[stage]];
    return p && e ? [daysBetween(p.from, e.from), daysBetween(p.to, e.to)] : [0, 0];
  };
  const missed = (stage: StageKey | null): number => {
    const [p, e] = stage ? [plan[stage], expected[stage]] : [];
    return p && e ? missedBy(p, e) : 0;
  };

  // Sowing.
  const sown = plan.sowIndoors ? 'sowIndoors' : plan.sowDirect ? 'sowDirect' : null;
  if (sown && plan[sown]) settle(sown, plan[sown], true);
  if (plan.prickOut) settle('prickOut', move(plan.prickOut, ...shiftOf('sowIndoors')), false);

  let drift = missed(sown);
  let isAssumedPlanted = false;

  // Planting out. Sowing early does not bring it forward for a crop that waits for the frost.
  if (plan.plantOut) {
    const bySowing = missed(sown);
    let days = hardiness === 'hardy' ? bySowing : Math.max(0, bySowing);
    if (plan.hardenOff) {
      const hardening = move(plan.hardenOff, days);
      settle('hardenOff', hardening, false);
      if (actual.hardenOff) {
        days += Math.max(0, missedBy(hardening, expected.hardenOff as DateWindow));
      }
    }
    const when = move(plan.plantOut, days);
    isAssumedPlanted =
      !actual.plantOut && lastDone >= 0 && today > addDays(when.to, LONG_PLANTED_DAYS);
    settle('plantOut', when, !isAssumedPlanted);
    const late = missedBy(when, expected.plantOut as DateWindow);
    // Time held up in pots is partly made up once the roots are in the ground.
    drift = maturityStage(crop, plan) === 'plantOut' ? days + late : drift + heldUp(late);
  }

  // Harvest.
  const ground = plan.plantOut ? 'plantOut' : sown;
  if (plan.firstHarvest) {
    settle('firstHarvest', expectedHarvest(plan.firstHarvest), false);
  }
  if (plan.lastHarvest) {
    const [from, to] = shiftOf('firstHarvest');
    const frostDay = firstFrostAfter((plan.firstHarvest ?? plan.lastHarvest).from, frost);
    const endsWithFrost = hardiness === 'tender' && plan.lastHarvest.to >= addDays(frostDay, -1);
    // A crop that picks until the frost does so however early it started.
    const last = move(plan.lastHarvest, from, endsWithFrost ? Math.max(0, to) : to);
    const cap = (d: ISODate) =>
      hardiness === 'tender' && (plan.lastHarvest as DateWindow).to <= frostDay
        ? earlier(d, frostDay)
        : d;
    const first = expected.firstHarvest?.from ?? last.from;
    settle(
      'lastHarvest',
      { from: later(cap(last.from), first), to: later(cap(last.to), first) },
      false,
    );
  }
  if (plan.clear) {
    const anchor = plan.lastHarvest ? 'lastHarvest' : ground;
    settle('clear', move(plan.clear, anchor ? shiftOf(anchor)[1] : 0), false);
  }
  // Things that happened without being planned.
  for (const stage of order) {
    const date = actual[stage];
    if (!due[stage] && date) settle(stage, { from: date, to: date }, false);
  }

  /** The first harvest follows the date that the crop's days are counted from. */
  function expectedHarvest(planned: DateWindow): DateWindow {
    const bySeason = isPerennial(crop) || harvestSeason(choice) !== null;
    if (bySeason) {
      const isMoved = ground !== null && missed(ground) !== 0;
      const season = (isMoved && harvestPlan(choice, expected, frost).firstHarvest) || planned;
      drift = daysBetween(planned.from, season.from);
      return season;
    }
    const base = maturityStage(crop, plan);
    if (!base) return planned;
    const [from, to] = shiftOf(base);
    const [d, e] = [due.plantOut, expected.plantOut];
    const held = base !== 'plantOut' && d && e ? heldUp(missedBy(d, e)) : 0;
    return move(planned, from + held, to + held);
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

  if (planting.plan.firstHarvest && actual.firstHarvest) {
    drift = missedBy(planting.plan.firstHarvest, expected.firstHarvest as DateWindow);
  }
  return {
    stages,
    get: (stage) => stages.find((s) => s.stage === stage),
    next: stages.find((s) => s.state === 'next') ?? null,
    driftDays: drift,
    lapsed: isLapsed,
    established: root === null,
  };
}

/** The last day on which an unlogged start is late rather than missed. */
function lastUsefulStart(
  choice: CropChoice,
  planned: DateWindow,
  root: StageKey,
  frost: FrostDates,
): ISODate {
  const grace = addDays(planned.to, LATE_START_DAYS);
  if (firstStage(choice.method) !== root) return grace;
  for (const year of [yearOf(planned.from) - 1, yearOf(planned.from)]) {
    const last = lastStartDate(choice, frost, year);
    if (last >= planned.from) return later(grace, last);
  }
  return grace;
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
  /** The first day that the ground is free again. Null for a crop that stays, such as rhubarb. */
  until: ISODate | null;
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
  if (actual.clear) return { from, until: actual.clear };
  if (actual.lastHarvest && isLifted(ctx.crop)) return { from, until: actual.lastHarvest };
  const planned = e.get('clear')?.expected.to ?? null;
  if (planting.failed) return { from, until: planned ? earlier(planned, ctx.today) : ctx.today };
  if (isPerennial(ctx.crop) || planned === null) return { from, until: null };
  // Nobody has said it is gone, so it is still there.
  return { from, until: isIn ? later(planned, addDays(ctx.today, 1)) : planned };
}

/**
 * The plan to store so that `stage` is expected in `window`. Moving a start that has not happened
 * plans the rest afresh, with its waits for the frost; after that, later stages keep their
 * distance. For a stage that has happened, change its date with `logStage` instead.
 */
export function editWindow(
  planting: Scheduled,
  stage: StageKey,
  when: DateWindow,
  ctx: ScheduleContext,
): Plan {
  const plan = { ...basePlan(planting, ctx) };
  const choice = choiceOf(planting, ctx);
  if (stage === firstStage(choice.method) && !rootStage(planting.actual)) {
    return planFrom(choice, when, frostOr(ctx.frost, ctx.today));
  }
  const old = plan[stage];
  const seen = expectationOf(planting, ctx).get(stage);
  if (!old || !seen) return { ...plan, [stage]: when };
  // Take off the shift that `expectationOf` puts on, so that it comes out at `window`.
  const next = {
    from: addDays(when.from, daysBetween(seen.due.from, old.from)),
    to: addDays(when.to, daysBetween(seen.due.to, old.to)),
  };
  plan[stage] = next;
  const [from, to] = [daysBetween(old.from, next.from), daysBetween(old.to, next.to)];
  for (const following of STAGES.slice(STAGES.indexOf(stage) + 1)) {
    const w = plan[following];
    if (w) plan[following] = move(w, from, to);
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
