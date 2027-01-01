/**
 * What to expect of a planting now, given its plan and what has actually happened. Nothing here is
 * stored: `Planting.plan` stays what the user planned, so a corrected or undone log puts every
 * later date right again.
 */
import { addDays, daysBetween, inYearlyWindow, onYear, yearOf } from '../dates';
import type {
  Crop,
  CropMethod,
  DateWindow,
  FrostDates,
  Harvest,
  ISODate,
  Pin,
  Planting,
  PlantingStatus,
  StageKey,
  Variety,
} from '../types';
import { earlier, later } from './anchors';
import {
  type CropChoice,
  canLiftAll,
  cropsAgain,
  firstStage,
  hardenOffDays,
  isLifted,
  isPerennial,
  isTransplanted,
  methodOf,
  perennialSeasons,
  rootStage,
  STAGES,
} from './crop';
import {
  clearingAfter,
  frostOr,
  harvestPlan,
  isMovable,
  type Lead,
  lastStartDate,
  midpoint,
  PLANTING_DAYS,
  type Plan,
  planFrom,
  plantingAgeDays,
  plantOutWindow,
  prickOutWindow,
  seasonOf,
} from './resolve';

/**
 * A planting with its harvest log folded in, because logging a harvest does not itself write
 * `actual.firstHarvest`. Use it before asking anything here about a planting that has a log. A crop
 * that is still being picked is not over, so the last picking counts too.
 */
export function withHarvests<P extends Pick<Planting, 'id' | 'actual'>>(
  planting: P,
  harvests: readonly Pick<Harvest, 'plantingId' | 'date'>[],
): P & Picked {
  const dates = harvests.filter((h) => h.plantingId === planting.id).map((h) => h.date);
  const { firstHarvest } = planting.actual;
  const all = [...dates, ...(firstHarvest ? [firstHarvest] : [])].sort();
  const [first, last] = [all.at(0), all.at(-1)];
  if (!first || last === firstHarvest) return planting;
  return { ...planting, actual: { ...planting.actual, firstHarvest: first }, lastPicked: last };
}

interface Picked {
  /** The last day in its harvest log. Never stored: `withHarvests` puts it there. */
  lastPicked?: ISODate | undefined;
}

/** The parts of a planting that dates depend on. */
export type Scheduled = Pick<Planting, 'plan' | 'pinned' | 'actual' | 'failed' | 'methodId'> &
  Picked;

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
  due: Readonly<DateWindow>;
  /** When it will really be. Never in the past for a sowing or planting still to do. */
  expected: Readonly<DateWindow>;
  /** It goes by a date that the user set, or that waits for a bed, and nothing has overtaken that. */
  pinned: boolean;
}

export interface Expectation {
  /** In order. Only the stages that this planting has. */
  stages: readonly StageExpectation[];
  get(stage: StageKey): StageExpectation | undefined;
  /** The next stage to do. Null when finished, failed or lapsed. */
  next: StageExpectation | null;
  /** Days that the first harvest has moved against the plan as it comes to now. Positive = later. */
  driftDays: number;
  /** It was never started, and it is now too late in the season to start it. */
  lapsed: boolean;
  /** It was already in the ground when it was added, so there is nothing to start. */
  established: boolean;
  /** The spring in which a leaf crop that stood the winter is cut once more, if it has one. */
  again: Readonly<DateWindow> | null;
  /** When it must have been over. Nobody has said so, but its season ended long ago. */
  gone: ISODate | null;
}

/** Days after its window that an unlogged sowing is still taken to be just late. */
const LATE_START_DAYS = 21;

/** Days after which plants that were raised are taken to be in their bed, logged or not. */
const LONG_PLANTED_DAYS = 45;

/**
 * Days after its season that a crop of which nobody has said anything is taken to be gone. Leeks and
 * parsnips can stand for months before anyone lifts the last of them.
 */
const LONG_OVER_DAYS = 56;
const STANDS_ON_DAYS = 120;

/** Growth starts again about then, and in May what stood the winter runs to seed (RHS, on chard). */
const SPRING_CUTS = { from: '03-15', to: '05-31' } as const;

/** A start moved by more than this is another season's, so dates set for the old one are not. */
const ANOTHER_SEASON_DAYS = 183;
/** One moved by more than this grows in other weather than its harvest was shifted for. */
const AS_WARM_DAYS = 42;

const HARVEST_STAGES: readonly StageKey[] = ['firstHarvest', 'lastHarvest', 'clear'];

const move = (w: DateWindow, days: number): DateWindow => ({
  from: addDays(w.from, days),
  to: addDays(w.to, days),
});

const day = (date: ISODate): DateWindow => ({ from: date, to: date });

const notBefore = (w: DateWindow, limit: DateWindow): DateWindow => ({
  from: later(w.from, limit.from),
  to: later(w.to, limit.to),
});

/** The same for a date that the user chose. A day stays a day: the first that suits all of it. */
const pushed = (w: DateWindow, limit: DateWindow): DateWindow =>
  w.from === w.to ? day(later(w.from, limit.to)) : notBefore(w, limit);

export const endingBy = (w: DateWindow, limit: DateWindow): DateWindow => ({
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

/** Whether it holds a date, and does not only say how much later the crop is than usual. */
export const isDate = ({ shiftDays }: Pick<Pin, 'shiftDays'>): boolean => shiftDays === undefined;

/** Dates that the user set, by stage, with the lead that each has on the crop. */
type OwnDates = Partial<Record<StageKey, { when: DateWindow } & Lead & Pick<Pin, 'shiftDays'>>>;

export interface Base {
  plan: Plan;
  /** What to store of it: the same, but with every date as the user set it. */
  stored: Plan;
  /** Every pin, also those that do not hold at the moment. */
  pins: readonly Pin[];
  own: OwnDates;
  choice: CropChoice;
  frost: FrostDates;
}

/**
 * The plan to measure against, and the way of growing it. Usually the stored ones; when what
 * happened was started in a way the plan does not have, the rest is worked out from that.
 */
export function basePlan(planting: Scheduled, ctx: ScheduleContext): Base {
  const { actual } = planting;
  const frost = frostOr(ctx.frost, ctx.today);
  let stored = planting.plan;
  // A plan with no start in it did not come from the engine, so all of it is the user's.
  const allOfIt = () => STAGES.filter(isMovable).filter((stage) => stored[stage]);
  let pins: readonly Pin[] =
    planting.pinned ?? (rootStage(stored) ? [] : allOfIt().map((stage) => ({ stage, sooner: 0 })));
  const started = rootStage(actual);
  const isAsPlanned = !started || Boolean(stored[started]);
  const choice = startedAs(choiceOf(planting, ctx), isAsPlanned ? rootStage(stored) : started);
  if (started && !isAsPlanned) {
    pins = pins.filter(
      (pin) => isDate(pin) && HARVEST_STAGES.includes(pin.stage) && stored[pin.stage],
    );
    const kept = pins.map(({ stage }) => [stage, stored[stage]]);
    const fresh = planFrom(choice, day(actual[started] as ISODate), frost);
    stored = { ...fresh, ...Object.fromEntries(kept) };
  }
  const own = ownDates(stored, pins);
  const out = stored.plantOut && !own.plantOut && modelled('plantOut', stored, choice, frost);
  const plan = out ? { ...stored, plantOut: out } : stored;
  return { plan, stored, pins, own, choice, frost };
}

/**
 * What the pins come to, when those that were set later have had their way with the earlier ones.
 * Moving the harvest past the day for clearing takes that along, and moving it right over lets it go.
 * In a plan without a start it always comes along, because nothing else says when it would be then.
 */
function ownDates(plan: Plan, pins: readonly Pin[]): OwnDates {
  const root = rootStage(plan);
  const from = root && plan[root]?.from;
  const own: OwnDates = {};
  for (const { stage, start, ...lead } of pins) {
    const when = plan[stage];
    if (!when) continue;
    const most = lead.shiftDays === undefined ? ANOTHER_SEASON_DAYS : AS_WARM_DAYS;
    if (start && from && Math.abs(daysBetween(start, from)) > most) continue;
    own[stage] = { when, ...lead };
    if (lead.shiftDays !== undefined) continue;
    const at = HARVEST_STAGES.indexOf(stage);
    for (const next of at < 0 ? [] : HARVEST_STAGES.slice(at + 1)) {
      const [set, asked] = [own[next], plan[next]];
      if (!set || !asked) continue;
      if (root && asked.to < when.from) delete own[next];
      else own[next] = { ...set, when: pushed(set.when, when) };
    }
  }
  return own;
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
const startsOf = ({ sowIndoors, sowDirect, plantOut }: Plan): Plan => ({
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
  lateDays?: number,
): DateWindow | undefined {
  const harvest = (first?: DateWindow) =>
    harvestPlan(choice, startsOf(plan), frost, first, lateDays);
  const sowing = plan.sowIndoors ?? plan.sowDirect;
  switch (stage) {
    case 'prickOut':
      return plan.sowIndoors && prickOutWindow(plan.sowIndoors);
    case 'hardenOff':
      return plan.plantOut && move(plan.plantOut, -hardenOffDays(choice));
    case 'plantOut':
      return sowing && plantOutWindow(choice, sowing, frost);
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
 * When planting out falls due after a sowing: on the planned day, or once the plants are ready when
 * that is later. They are ready at the usual age, less the lead that the user gave them, and after
 * their full time of hardening off once that has begun, unless the user cut it short. Sowing early
 * does not bring it forward, because the plan may be waiting for the frost to pass or for a bed.
 */
function plantOutAfter(
  { plan, own, choice }: Base,
  sown: DateWindow | undefined,
  hardened?: ISODate,
): DateWindow {
  const out = plan.plantOut as DateWindow;
  if (!sown) return out;
  const { sooner = 0, hardenDays = hardenOffDays(choice) } = own.plantOut ?? {};
  const grown = later(sown.from, addDays(sown.from, plantingAgeDays(choice.method) - sooner));
  const from = later(grown, hardened ? addDays(hardened, hardenDays) : grown);
  if (from <= out.from) return out;
  const least = Math.min(PLANTING_DAYS, daysBetween(out.from, out.to));
  return { from, to: later(out.to, addDays(from, least)) };
}

/** The user's window, put back when the crop cannot be ready for it. What can be kept of it stays. */
function putBack(own: DateWindow, ready: DateWindow): DateWindow {
  const days = Math.max(0, daysBetween(own.from, ready.from));
  const { from, to } = move(own, days);
  return { from, to: earlier(to, later(own.to, ready.to)) };
}

type Timeline = Omit<Expectation, 'driftDays'>;

/** The last answer for each planting: a map or a timeline asks for the same one again and again. */
const answers = new WeakMap<Scheduled, { ctx: ScheduleContext; answer: Expectation }>();

/** Works out every stage's dates from the plan and what has happened so far. */
export function expectationOf(planting: Scheduled, ctx: ScheduleContext): Expectation {
  const before = answers.get(planting);
  if (before && isSame(before.ctx, ctx)) return before.answer;
  const base = basePlan(planting, ctx);
  const now = timelineOf(base, planting, ctx);
  const answer = { ...now, driftDays: driftOf(base, now, ctx) };
  const { crop, variety, frost, today } = ctx;
  answers.set(planting, { ctx: { crop, variety, frost, today }, answer });
  return answer;
}

const isSame = (a: ScheduleContext, b: ScheduleContext) =>
  a.crop === b.crop && a.variety === b.variety && a.frost === b.frost && a.today === b.today;

/**
 * When each stage is due as long as nothing is late: what the plan comes to with the frost dates and
 * crop data of today. Measure against this and not against `plan`, which keeps a date that the user
 * set even while it does not hold.
 */
export function asPlanned(planting: Scheduled, ctx: ScheduleContext): Plan {
  return onTime(basePlan(planting, ctx), ctx);
}

function onTime(base: Base, ctx: ScheduleContext): Plan {
  const root = rootStage(base.stored);
  const today = root ? (base.stored[root] as DateWindow).from : ctx.today;
  const { stages } = timelineOf(base, { actual: {} }, { ...ctx, today });
  return Object.fromEntries(stages.map((s) => [s.stage, { ...s.due }]));
}

/**
 * Days by which the first harvest has moved. Until it is picked, late starts move it, each compared
 * with the nearest day that was planned for it. After that, it is how far it was from the plan.
 */
function driftOf(base: Base, now: Timeline, ctx: ScheduleContext): number {
  const first = now.get('firstHarvest') ?? now.get('clear');
  if (!first) return 0;
  if (first.stage === 'firstHarvest' && first.state === 'done') {
    const { firstHarvest } = onTime(base, ctx);
    return firstHarvest ? missedBy(firstHarvest, first.expected) : 0;
  }
  const starts = plannedStarts(base, now);
  if (STAGES.every((s) => !starts[s] || starts[s] === now.get(s)?.expected.from)) return 0;
  const planned = timelineOf(base, { actual: starts }, ctx).get(first.stage);
  return planned ? daysBetween(planned.due.from, first.due.from) : 0;
}

/** For each start, the nearest day that was planned for it. It is not late while its window is open. */
function plannedStarts(base: Base, now: Timeline): Planting['actual'] {
  const { plan } = base;
  const starts: Planting['actual'] = {};
  const sowing = plan.sowIndoors ? 'sowIndoors' : plan.sowDirect ? 'sowDirect' : null;
  const sown = sowing && now.get(sowing)?.expected.from;
  if (sowing && sown) starts[sowing] = nearestIn(plan[sowing] as DateWindow, sown);
  const out = now.get('plantOut')?.expected.from;
  if (plan.plantOut && out) {
    const dueAfter = (date?: ISODate | null) => plantOutAfter(base, date ? day(date) : undefined);
    const planned = dueAfter(sowing && starts[sowing]);
    const wasted = daysBetween(planned.from, dueAfter(sown).from);
    const open = { from: plan.plantOut.from, to: planned.to };
    starts.plantOut = nearestIn(open, addDays(out, -wasted));
  }
  return starts;
}

/** What is due when, and how far it has got, if this is what has happened. */
function timelineOf(
  base: Base,
  { actual, failed, lastPicked }: Pick<Scheduled, 'actual' | 'failed' | 'lastPicked'>,
  ctx: ScheduleContext,
): Timeline {
  const { crop, today } = ctx;
  const { plan, own, choice, frost } = base;
  const root = rootStage(plan) ?? rootStage(actual);

  const order = STAGES.filter((s) => plan[s] || actual[s]);
  const lastDone = order.reduce((n, s, i) => (actual[s] ? i : n), -1);
  const isPassed = (stage: StageKey) => !actual[stage] && order.indexOf(stage) < lastDone;

  const rootPlan = root ? plan[root] : undefined;
  const isLapsed =
    root !== null &&
    rootPlan !== undefined &&
    lastDone < 0 &&
    !failed &&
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
    } else if (waits && !isLapsed && !failed) {
      expected[stage] = { from: later(when.from, today), to: later(when.to, today) };
    } else {
      expected[stage] = when;
    }
  };

  const engine = (stage: StageKey, from: Plan) =>
    modelled(stage, from, choice, frost, own[stage]?.shiftDays) ?? (plan[stage] as DateWindow);
  const overtaken = new Set<StageKey>();
  const isPinned = (stage: StageKey) =>
    own[stage] !== undefined && own[stage].shiftDays === undefined && !overtaken.has(stage);

  // From sowing to planting out.
  const sowing = plan.sowIndoors ? 'sowIndoors' : plan.sowDirect ? 'sowDirect' : null;
  if (sowing) settle(sowing, plan[sowing] as DateWindow, true);
  const sown = sowing ? expected[sowing] : undefined;
  if (plan.prickOut) settle('prickOut', engine('prickOut', expected), false);
  let isAssumedPlanted = false;
  if (plan.plantOut) {
    if (plan.hardenOff) {
      settle('hardenOff', engine('hardenOff', { plantOut: plantOutAfter(base, sown) }), false);
    }
    const out = plantOutAfter(base, sown, actual.hardenOff);
    isAssumedPlanted =
      !actual.plantOut && !failed && lastDone >= 0 && today > addDays(out.to, LONG_PLANTED_DAYS);
    settle('plantOut', out, !isAssumedPlanted);
  }

  // Harvest and clearing.
  const ground = (expected.plantOut ?? expected.sowDirect)?.from;
  HARVEST_STAGES.forEach((stage, i) => {
    if (!plan[stage]) return;
    const first = expected.firstHarvest;
    let began = ground;
    if (stage === 'lastHarvest') began = first?.from;
    if (stage === 'clear') began = latest(ground, actual.firstHarvest, actual.lastHarvest);
    // Picking a few more after the day that the user set moves that day, and does not undo it.
    const after = stage === 'firstHarvest' ? began : latest(began, lastPicked);
    let when = engine(stage, expected);
    // The user may expect the first of it as late as the season ends as a rule.
    if (stage === 'lastHarvest' && first && isPinned('firstHarvest')) when = notBefore(when, first);
    const set = own[stage]?.shiftDays === undefined ? own[stage] : undefined;
    if (set && stage === 'firstHarvest') when = putBack(set.when, move(when, -set.sooner));
    else if (set && began && set.when.to < began) overtaken.add(stage);
    else if (set) when = set.when;
    settle(stage, after ? notBefore(when, day(after)) : when, false);
    if (!isPinned(stage)) return;
    // The user wants it over by then, so what comes before it is over by then too.
    const end = due[stage] as DateWindow;
    for (const s of HARVEST_STAGES.slice(0, i)) {
      if (actual[s] || !due[s]) continue;
      due[s] = endingBy(due[s], end);
      expected[s] = endingBy(expected[s] as DateWindow, end);
    }
  });
  // Things that happened without being planned.
  for (const stage of order) {
    const date = actual[stage];
    if (!due[stage] && date) settle(stage, { from: date, to: date }, false);
  }

  let hasNext = false;
  const isOver = Boolean(failed || isLapsed || actual.clear || isFinished({ actual }, crop));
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

  const isIn = Boolean(actual.plantOut ?? actual.sowDirect ?? actual.firstHarvest);
  const end = expected.clear?.to;
  const isLeft = !isOver && (isIn || isAssumedPlanted) && !isPerennial(crop) && end !== undefined;
  const isUpToCrop = !isPinned('clear') && !isPinned('lastHarvest') && !actual.lastHarvest;
  const again = isLeft && isUpToCrop && cropsAgain(crop) ? springAfter(end, ground) : null;
  const over = isLeft ? (again?.to ?? end) : null;
  const lingers = crop.harvest.style === 'stand' ? STANDS_ON_DAYS : LONG_OVER_DAYS;

  return {
    stages,
    get: (stage) => stages.find((s) => s.stage === stage),
    next: stages.find((s) => s.state === 'next') ?? null,
    lapsed: isLapsed,
    established: root === null,
    again,
    gone: over && today > addDays(over, lingers) ? over : null,
  };
}

/** The first spring after a season that ends in autumn or winter. Null for one that ends in spring. */
function springAfter(end: ISODate, ground: ISODate | undefined): DateWindow | null {
  // It has to have been there before the winter, and it does not stand a second one.
  const year = yearOf(ground ?? end) + 1;
  const spring = { from: onYear(SPRING_CUTS.from, year), to: onYear(SPRING_CUTS.to, year) };
  return end < spring.to ? spring : null;
}

/** The last day on which an unlogged start is late rather than missed. */
function lastUsefulStart(choice: CropChoice, planned: DateWindow, frost: FrostDates): ISODate {
  const grace = addDays(planned.to, LATE_START_DAYS);
  return later(grace, lastStartDate(choice, frost, seasonOf(choice, frost, planned.from)));
}

/** Plants that are ready for their bed keep in their pots for about this long. */
const KEEPS_IN_POTS_DAYS = 21;

/**
 * Until when a crop can wait to go into its bed: the last day worth sowing on or, for plants that
 * were raised, for as long as they keep. Null for one that is there, or that was never started.
 */
export function canWaitUntil(planting: Scheduled, ctx: ScheduleContext): ISODate | null {
  const e = expectationOf(planting, ctx);
  // One that was noted as sown without ever being planned has its start from that.
  const { plan, choice, frost } = basePlan(planting, ctx);
  const start = e.stages.find(({ stage }) => stage === rootStage(plan))?.due;
  if (!start || isInBed(e)) return null;
  const last = lastStartDate(choice, frost, seasonOf(choice, frost, start.from));
  const out = isTransplanted(choice.method) ? e.get('plantOut')?.due : undefined;
  if (!out) return last;
  const grown = addDays(last, plantingAgeDays(choice.method));
  return earlier(grown, addDays(out.to, KEEPS_IN_POTS_DAYS));
}

/**
 * The last day for the step that comes next in starting a crop: to sow it, or to plant out what was
 * raised. Null when it is started, or was planned in no way.
 */
export function lastChanceOf(planting: Scheduled, ctx: ScheduleContext): ISODate | null {
  const { actual } = planting;
  if (actual.sowIndoors ?? actual.sowDirect) return canWaitUntil(planting, ctx);
  const e = expectationOf(planting, ctx);
  const { plan, choice, frost } = basePlan(planting, ctx);
  const start = e.stages.find(({ stage }) => stage === rootStage(plan))?.due;
  return start && !isInBed(e)
    ? lastStartDate(choice, frost, seasonOf(choice, frost, start.from))
    : null;
}

/** Every stage's expected window (03 §5.5 `reflow`): actual dates move everything after them. */
export function reflow(planting: Scheduled, ctx: ScheduleContext): Plan {
  return Object.fromEntries(
    expectationOf(planting, ctx).stages.map((s) => [s.stage, { ...s.expected }]),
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

/** In its bed, whether or not anybody logged when it went there. */
export function isInBed(e: Expectation): boolean {
  const state = (e.get('plantOut') ?? e.get('sowDirect'))?.state;
  return e.established || state === 'done' || state === 'skipped';
}

export interface GroundPeriod {
  /** Null when it was already there before the app was used. */
  from: ISODate | null;
  /** The first day that the ground is likely to be free. Null for a crop that stays. */
  until: ISODate | null;
  /** The day it could be free if the space were wanted for something else. Null as for `until`. */
  soonest: ISODate | null;
}

/** It failed before it was due in its bed, and nobody noted that it went there sooner. */
const diedInPots = ({ failed, actual }: Scheduled, e: Expectation): boolean => {
  const out = e.get('plantOut');
  if (!failed || !out || !actual.clear || !(actual.sowIndoors ?? actual.sowDirect)) return false;
  return out.state !== 'done' && !actual.firstHarvest && actual.clear < out.due.from;
};

/**
 * When a planting takes up room in its bed. Null when it never did: still unplanted when it
 * failed or lapsed.
 */
export function groundPeriod(planting: Scheduled, ctx: ScheduleContext): GroundPeriod | null {
  const e = expectationOf(planting, ctx);
  const { actual } = planting;
  const inGround = e.get('plantOut') ?? e.get('sowDirect');
  const isIn = isInBed(e);
  if ((planting.failed || e.lapsed) && !isIn) return null;
  if (diedInPots(planting, e)) return null;

  const from = inGround?.expected.from ?? null;
  const endingOn = (date: ISODate | null): GroundPeriod => ({ from, until: date, soonest: date });
  if (actual.clear) return endingOn(actual.clear);
  if (actual.lastHarvest && isLifted(ctx.crop)) return endingOn(actual.lastHarvest);
  const clearing = e.get('clear')?.expected;
  const planned = clearing ? midpoint(clearing) : null;
  if (planting.failed) return endingOn(planned ? earlier(planned, ctx.today) : ctx.today);
  if (planned === null) return endingOn(null);
  if (e.gone) return endingOn(earlier(planned, e.gone));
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
