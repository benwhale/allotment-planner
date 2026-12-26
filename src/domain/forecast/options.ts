/** The ways out when ground comes free too late or too soon, as an experienced grower knows them. */
import { addDays, daysBetween, yearOf } from '../dates';
import { area } from '../geometry';
import { bedsFor, type PlotRecords as GrowRecords } from '../grow-list/beds';
import { wantedToMove } from '../grow-list/wanted';
import { formatDay } from '../reasons/format';
import { bedHistory, type RotationContext, rotationCheck } from '../rotation';
import {
  bestWays,
  choiceOf,
  cropNoun,
  expectationOf,
  firstStage,
  frostUnderCover,
  type GapPlan,
  groundPeriod,
  isPerennial,
  isTransplanted,
  lastStartDate,
  planForGap,
  plantingAgeDays,
  seasonOf,
  seasonYearOf,
  withVariety,
} from '../schedule';
import { canLiftAll } from '../schedule/crop';
import { frostOr, maxHoldDays, plantBy, plantOutWindow } from '../schedule/resolve';
import { goWellTogether } from '../sharing';
import { freeDuring, isForBeds, regionForCount, spacingOf } from '../spacing';
import type {
  Crop,
  CropMethod,
  DateWindow,
  FrostDates,
  ISODate,
  PlanAdjustment,
  Planting,
  Reason,
  Rect,
  SeedPacket,
} from '../types';
import { earlier, later, midday } from './estimate';
import { dueInBed } from './follow';
import type { Foreseen } from './plot';

export interface AdjustRecords extends GrowRecords {
  seedPackets: readonly SeedPacket[];
  /** Crops on the grow list that have no bed yet. */
  wished: readonly { cropId: string }[];
}

export interface Plot {
  records: AdjustRecords;
  crops: readonly Crop[];
  all: readonly Foreseen[];
  frost: FrostDates;
  today: ISODate;
}

/** One way out, without the parts that all the ways out of a problem have in common. */
export type Option = Pick<
  PlanAdjustment,
  'kind' | 'title' | 'bedId' | 'changes' | 'moves' | 'drops' | 'create' | 'jobs' | 'reasons'
>;

/** A follow-on that cannot go in when it was to. */
export interface Late {
  first: Foreseen;
  next: Foreseen;
  /** When it was due, and when the ground is there for it. */
  due: ISODate;
  free: ISODate;
  /** When something else is to have the ground after it. */
  until: ISODate | null;
}

/** The days over which something is planted or sown once it can be. */
const DAYS_TO_DO_IT = 6;
/** A crop that keeps in its pots for no longer than this does not like it. */
const HATES_WAITING_DAYS = 7;
/** Bare for longer than this, the ground could have something else first. */
const LONG_WAIT_DAYS = 28;
/** What the crop before leaves in time for this many days' delay is as good as in time. */
const GIVE_DAYS = 7;

const nounOf = ({ ctx }: Foreseen) => cropNoun(ctx.crop);
const about = (from: ISODate, days = DAYS_TO_DO_IT): DateWindow => ({
  from,
  to: addDays(from, days),
});
const bedOf = ({ planting }: Foreseen) => planting.bedId as string;
const idOf = ({ planting }: Foreseen) => planting.id;

const sowingOf = ({ sowIndoors, sowDirect }: Planting['actual']) => sowIndoors ?? sowDirect;
/** What puts it into its bed: seed, or plants, sets and tubers. */
const groundStage = (method: CropMethod) =>
  firstStage(method) === 'sowDirect' ? 'sowDirect' : 'plantOut';
const isStarted = ({ planting }: Foreseen) => sowingOf(planting.actual) !== undefined;

// ── The follow-on can wait ───────────────────────────────────────────────────

/** Plants that were raised wait in a bigger pot. Null when they would not stand it, or for seed. */
export function hold({ next, due, free }: Late): Option | null {
  const { planting, ctx } = next;
  const { method } = choiceOf(planting, ctx);
  const sown = planting.actual.sowIndoors;
  if (!sown || !isTransplanted(method)) return null;
  const most = maxHoldDays(method);
  const waits = daysBetween(addDays(sown, plantingAgeDays(method)), free);
  const last = plantBy(method, frostOr(ctx.frost, ctx.today), sown);
  if (most <= HATES_WAITING_DAYS || waits > most || (last && free > last)) return null;
  const noun = nounOf(next);
  return {
    kind: 'hold-and-pot-on',
    title: `Pot on the ${noun} and plant them about ${formatDay(free)}`,
    bedId: bedOf(next),
    changes: [{ plantingId: planting.id, stage: 'plantOut', ...about(free) }],
    jobs: [{ title: `Pot on the ${noun}`, due: later(ctx.today, addDays(due, -7)) }],
    reasons: [
      { kind: 'hold-limit', cropId: ctx.crop.id, days: most },
      ...(last
        ? [
            {
              kind: 'latest-date' as const,
              cropId: ctx.crop.id,
              date: last,
              stage: 'plant' as const,
            },
          ]
        : []),
    ],
  };
}

/** What is not sown yet is sown later. Null when there would be nothing worth having from it. */
export function shift({ next, free, until }: Late): Option | null {
  if (isStarted(next)) return null;
  const plan = planFor(next, { from: free, to: until });
  if (!plan) return null;
  return {
    kind: 'shift-follow-on',
    ...changedTo(next, plan),
    reasons: picking(next.ctx.crop, plan.plan),
  };
}

function planFor(one: Foreseen, gap: { from: ISODate; to: ISODate | null }): GapPlan | null {
  const { planting, ctx } = one;
  const plan = planForGap(choiceOf(planting, ctx), frostOr(ctx.frost, ctx.today), gap, ctx.today);
  return plan && plan.idleDays <= LONG_WAIT_DAYS ? plan : null;
}

function changedTo(one: Foreseen, { plan }: GapPlan): Pick<Option, 'title' | 'bedId' | 'changes'> {
  const { planting, ctx } = one;
  const stages = (['sowIndoors', 'sowDirect', 'plantOut'] as const).filter((stage) => plan[stage]);
  const first = stages[0] ?? 'plantOut';
  const verb = first === 'plantOut' ? 'Plant' : 'Sow';
  return {
    title: `${verb} the ${cropNoun(ctx.crop)} about ${formatDay((plan[first] as DateWindow).from)}`,
    bedId: planting.bedId as string,
    changes: stages.map((stage) => ({
      plantingId: planting.id,
      stage,
      ...(plan[stage] as DateWindow),
    })),
  };
}

const picking = ({ id: cropId }: Crop, plan: Planting['plan']): Reason[] =>
  plan.firstHarvest ? [{ kind: 'first-picking', cropId, window: plan.firstHarvest }] : [];

// ── The follow-on cannot wait ────────────────────────────────────────────────

/** It goes in between the plants of the crop before, for the few pairs that are known to work. */
export function interplant({ first, next, due }: Late): Option | null {
  if (!goWellTogether(first.ctx.crop.id, next.ctx.crop.id) || next.planting.hostId) return null;
  const { method } = choiceOf(next.planting, next.ctx);
  if (isTransplanted(method) && !isStarted(next)) return null;
  const stage = groundStage(method);
  const { bedId, region, hostId } = first.planting;
  return {
    kind: 'interplant',
    title: `Put the ${nounOf(next)} in among the ${nounOf(first)}`,
    bedId: bedOf(next),
    changes: [{ plantingId: idOf(next), stage, ...about(later(due, next.ctx.today)) }],
    moves: [
      {
        plantingId: idOf(next),
        bedId: bedId as string,
        hostId: hostId ?? idOf(first),
        ...(region && { region }),
      },
    ],
    reasons: [{ kind: 'text', text: 'These two are known to share a bed well' }],
  };
}

/** Roots, potatoes and onions can be lifted while they are small. Beans come as they come. */
export function clearSoon({ first, next, due }: Late): Option | null {
  const { ctx, forecast } = first;
  if (!forecast) return null;
  const { likelyFirst } = forecast;
  const noun = nounOf(first);
  const day = later(due, ctx.today);
  if (canLiftAll(ctx.crop)) {
    if (likelyFirst > addDays(day, GIVE_DAYS)) return null;
    const by = later(day, likelyFirst);
    return {
      kind: 'clear-early',
      title: `Lift all of the ${noun} by ${formatDay(by)}`,
      bedId: bedOf(first),
      changes: [{ plantingId: idOf(first), stage: 'clear', from: by, to: by }],
      reasons: [{ kind: 'text', text: 'They will be smaller, and nothing after them is late' }],
    };
  }
  const { method } = choiceOf(next.planting, next.ctx);
  const stage = groundStage(method);
  if (addDays(likelyFirst, GIVE_DAYS) > day) return null;
  return {
    kind: 'part-clear',
    title: `Clear half of the ${noun}, and start the ${nounOf(next)} there`,
    bedId: bedOf(first),
    changes: [
      { plantingId: idOf(next), stage, from: day, to: later(midday(forecast.lastHarvest), day) },
    ],
    jobs: [{ title: `Clear the half of the ${noun} that gives least`, due: day }],
    reasons: [
      { kind: 'text', text: 'The other half goes on cropping, and its ground follows later' },
    ],
  };
}

/** Another bed that suits it and is free by then. */
export function moveBed({ next, due }: Late, plot: Plot): Option | null {
  const { planting, ctx } = next;
  const wanted = wantedToMove(planting, plot.records, plot.today);
  if (!wanted) return null;
  const until = groundPeriod(planting, ctx)?.until ?? null;
  for (const { bed, suits } of bedsFor(wanted, plot.records, plot.frost, plot.today)) {
    if (suits !== 'good' || bed.id === planting.bedId || bed.use !== 'annual') continue;
    const occupants = plot.all.flatMap((other) => {
      const period = groundPeriod(other.planting, other.ctx);
      const { id, region, bedId } = other.planting;
      return period && bedId === bed.id
        ? [{ id, region, from: period.from, until: period.until }]
        : [];
    });
    const { largest, freeFraction } = freeDuring(bed, occupants, later(due, plot.today), until);
    const region = largest && regionIn(largest, next, plot);
    if (!region) continue;
    const hasAll = !planting.region && planting.plantCount === undefined && freeFraction > 0.95;
    return {
      kind: 'move-bed',
      title: `Put the ${cropNoun(ctx.crop)} in ${bed.name}`,
      bedId: bed.id,
      changes: [],
      moves: [{ plantingId: planting.id, bedId: bed.id, ...(!hasAll && { region }) }],
      reasons: [{ kind: 'free-ground', from: later(due, plot.today), ...(until && { to: until }) }],
    };
  }
  return null;
}

/** Room for as many plants as were planned, or for most of the ground that they had. */
function regionIn(free: Rect, { planting, ctx }: Foreseen, { records }: Plot): Rect | null {
  const { plantCount, layout, region, bedId } = planting;
  if (plantCount) {
    return (
      regionForCount(
        free,
        spacingOf(withVariety(ctx.crop, ctx.variety), planting),
        layout,
        plantCount,
      )?.region ?? null
    );
  }
  const bed = records.beds.find(({ id }) => id === bedId);
  const needed = region ? area(region) : bed ? area(bed.shape) : 0;
  const share = needed / area(free);
  if (share > 1 / 0.6) return null;
  const part = Math.min(1, share);
  return free.w >= free.h
    ? { ...free, w: Math.round(free.w * part) }
    : { ...free, h: Math.round(free.h * part) };
}

// ── Something else ───────────────────────────────────────────────────────────

/** A catch crop is out of the way again within about this many days. */
const QUICK_DAYS = 75;

/** What does well as a second crop: research 10 §6.3. It goes first when nothing else tells. */
const SECOND_CROPS = new Set([
  ...['leek', 'kale', 'cavolo-nero', 'purple-sprouting-broccoli', 'winter-cabbage', 'calabrese'],
  ...['summer-sprouting-broccoli'],
  ...['spring-cabbage', 'beetroot', 'swede', 'carrot', 'turnip', 'winter-radish', 'spring-onion'],
  ...['chard', 'perpetual-spinach', 'spinach', 'florence-fennel', 'dwarf-french-bean', 'radish'],
  ...['lettuce-hearting', 'lettuce-loose-leaf', 'pak-choi', 'mizuna', 'rocket', 'lambs-lettuce'],
  ...['winter-purslane', 'garlic', 'broad-bean'],
]);

interface Fitting {
  crop: Crop;
  method: CropMethod;
  plan: GapPlan;
  score: number;
}

/** What still fits on some ground, the best first: what there is seed of, and what does well there. */
export function whatFits(
  gap: { bedId: string; from: ISODate; to: ISODate | null },
  { records, crops, frost, today }: Plot,
  kind: 'food' | 'catch' | 'green-manure',
  not: readonly string[] = [],
): Fitting[] {
  const cover = records.beds.find(({ id }) => id === gap.bedId)?.cover ?? 'open';
  const inBox = new Set(records.seedPackets.filter((p) => !p.finishedOn).map((p) => p.cropId));
  const wished = new Set(records.wished.map((w) => w.cropId));
  const grown = new Set(records.plantings.map((p) => p.cropId));
  const context: RotationContext = { ...records, crops: records.crop, frost, today };
  const history = bedHistory(gap.bedId, context, yearOf(gap.from) + 1);
  const fitting = crops.flatMap((crop): Fitting[] => {
    const isGreen = crop.category === 'green-manure';
    const isFood = crop.category === 'veg' || crop.category === 'herb';
    if (isGreen !== (kind === 'green-manure') || (!isGreen && !isFood)) return [];
    if (not.includes(crop.id) || isPerennial(crop) || !isForBeds(crop)) return [];
    const plans = bestWays({ crop })
      // Few people have plants of it at hand, and seed or sets are easy to come by.
      .filter(({ id }) => id !== 'plants' && id !== 'autumn-plants')
      .flatMap((method) => {
        const plan = planForGap({ crop, method }, frostUnderCover(frost, cover), gap, today);
        const fits = plan && plan.idleDays <= LONG_WAIT_DAYS && plan.overrunDays === 0;
        return fits ? [{ method, plan }] : [];
      })
      .sort((a, b) => a.plan.idleDays - b.plan.idleDays);
    const [best] = plans;
    if (!best) return [];
    const { plan } = best;
    const ground = (plan.plan.plantOut ?? plan.plan.sowDirect) as DateWindow;
    const end = plan.plan.clear ? midday(plan.plan.clear) : null;
    const days = end ? daysBetween(ground.from, end) : Infinity;
    if (kind === 'catch' && days > QUICK_DAYS) return [];
    const { level } = rotationCheck(
      { crop, year: seasonYearOf(plan.plan) ?? yearOf(gap.from), from: ground.from, to: end },
      history,
    );
    if (level === 'avoid') return [];
    const score =
      (inBox.has(crop.id) ? 4 : 0) +
      (wished.has(crop.id) ? 3 : 0) +
      (grown.has(crop.id) ? 1 : 0) +
      (SECOND_CROPS.has(crop.id) ? 1.5 : 0) +
      (level === 'ok' ? 1.5 : 0) -
      plan.idleDays / 14 -
      (kind === 'catch' ? days / 30 : 0);
    return [{ crop, ...best, score }];
  });
  return fitting.sort((a, b) => b.score - a.score || a.crop.id.localeCompare(b.crop.id));
}

/** Another crop, in place of what it `drops`, before what follows, or on ground that is just free. */
export function growInstead(
  { crop, method, plan }: Fitting,
  like: Planting,
  { drops, isBefore = false }: { drops?: string[]; isBefore?: boolean },
): Option {
  const start = plan.plan[firstStage(method)];
  const noun = cropNoun(crop);
  const isGreen = crop.category === 'green-manure';
  const title = isBefore ? `Fit in some ${noun} first` : `Grow some ${noun} there`;
  return {
    kind: isGreen ? 'green-manure' : drops ? 'swap-crop' : 'catch-crop',
    title: drops ? `Grow ${noun} there instead` : title,
    bedId: like.bedId as string,
    changes: [],
    ...(drops && { drops }),
    create: [
      {
        cropId: crop.id,
        methodId: method.id,
        bedId: like.bedId as string,
        ...(like.region && { region: like.region }),
        ...(start && { window: start }),
      },
    ],
    reasons: isGreen
      ? [{ kind: 'text', text: 'It feeds the soil and keeps weeds down until the next crop' }]
      : picking(crop, plan.plan),
  };
}

/** When the next of a series is sown this soon, it takes the place of the one that failed. */
const NEXT_IN_SERIES_DAYS = 14;

/** The same once more, in the same ground, while that is still worth it. */
export function sowAgain({ planting, ctx }: Foreseen, sown: ISODate, plot: Plot): Option | null {
  const { id, bedId, methodId, region, successionGroupId: series } = planting;
  const choice = choiceOf(planting, ctx);
  const frost = frostOr(ctx.frost, plot.today);
  const last = lastStartDate(choice, frost, seasonOf(choice, frost, sown));
  const isNextDue = plot.all.some((other) => {
    if (series === undefined || other.planting.successionGroupId !== series) return false;
    const due = other.planting.id === id ? null : dueInBed(other);
    return due !== null && due <= addDays(plot.today, NEXT_IN_SERIES_DAYS);
  });
  if (plot.today > last || bedId === null || isNextDue) return null;
  return {
    kind: 'resow',
    title: `Sow the ${cropNoun(ctx.crop)} again`,
    bedId,
    changes: [],
    drops: [id],
    create: [
      {
        cropId: ctx.crop.id,
        methodId,
        bedId,
        ...(region && { region }),
        window: { from: plot.today, to: earlier(addDays(plot.today, DAYS_TO_DO_IT), last) },
        like: id,
      },
    ],
    reasons: [{ kind: 'latest-date', cropId: ctx.crop.id, date: last, stage: 'sow' }],
  };
}

// ── The ground is there sooner ───────────────────────────────────────────────

/** The follow-on goes in as soon as it can. Null when that gains less than a week. */
export function bringForward(next: Foreseen, due: ISODate, free: ISODate): Option | null {
  const { planting, ctx } = next;
  const start = later(free, ctx.today);
  if (isStarted(next)) {
    const choice = choiceOf(planting, ctx);
    const sown = sowingOf(planting.actual) as ISODate;
    const { from } = plantOutWindow(
      choice,
      { from: sown, to: sown },
      frostOr(ctx.frost, ctx.today),
    );
    const day = later(start, from);
    if (!isTransplanted(choice.method) || daysBetween(day, due) < GIVE_DAYS) return null;
    return {
      kind: 'bring-forward',
      title: `Plant the ${nounOf(next)} about ${formatDay(day)}`,
      bedId: bedOf(next),
      changes: [{ plantingId: planting.id, stage: 'plantOut', ...about(day) }],
      reasons: [],
    };
  }
  const plan = planFor(next, { from: start, to: null });
  const ground = plan && (plan.plan.plantOut ?? plan.plan.sowDirect);
  if (!ground || daysBetween(ground.from, due) < GIVE_DAYS) return null;
  return {
    kind: 'bring-forward',
    ...changedTo(next, plan),
    reasons: picking(ctx.crop, plan.plan),
  };
}

/** Whether a planting has a stage that can still be moved. */
export const isToCome = ({ planting, ctx }: Foreseen): boolean =>
  !planting.failed &&
  !isStarted({ planting, ctx } as Foreseen) &&
  !expectationOf(planting, ctx).lapsed;
