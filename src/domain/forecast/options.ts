/** The ways out when ground comes free too late or too soon, as an experienced grower knows them. */
import { addDays, daysBetween } from '../dates';
import { area, largestFreeRect, localBedShape, overlapFraction } from '../geometry';
import { bedsFor, type PlotRecords as GrowRecords } from '../grow-list/beds';
import { allot } from '../grow-list/plots';
import { groundFor, wantedToMove } from '../grow-list/wanted';
import { formatDay } from '../reasons/format';
import {
  choiceOf,
  cropNoun,
  expectationOf,
  firstStage,
  type GapPlan,
  groundPeriod,
  isTransplanted,
  lastStartDate,
  methodOf,
  planForGap,
  plantingAgeDays,
  seasonOf,
  withVariety,
} from '../schedule';
import { canLiftAll } from '../schedule/crop';
import { frostOr, maxHoldDays, plantBy, plantOutWindow } from '../schedule/resolve';
import { goWellTogether } from '../sharing';
import { freeDuring, regionForCount, spacingOf, usualLayout } from '../spacing';
import { type BedSuggestion, type Drafted, type Gap, suggestForBed } from '../suggest';
import type {
  Crop,
  CropMethod,
  DateWindow,
  FrostDates,
  GrowItem,
  ISODate,
  PlanAdjustment,
  Planting,
  Reason,
  Rect,
  SeedPacket,
  Shape,
} from '../types';
import { earlier, later, midday } from './estimate';
import { dueInBed } from './follow';
import type { Foreseen } from './plot';

export interface AdjustRecords extends GrowRecords {
  seedPackets: readonly SeedPacket[];
}

export interface Plot {
  records: AdjustRecords;
  crops: readonly Crop[];
  /** The grow list. */
  items: readonly GrowItem[];
  /** What a draft that is not used yet has for the beds. */
  drafted?: Drafted;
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

/** Ground that something else could have. */
export interface FreeGround {
  /** The planting whose ground it is. */
  of: Planting;
  from: ISODate;
  /** These make way for it, and are in the ground or have been. */
  gone?: readonly Planting['id'][];
  /** It was only planned, and is not to come after all. */
  dropped?: Planting['id'];
}

/** A crop for some ground, and the part of that which it can have. Absent for the whole bed. */
export interface Fitting {
  crop: BedSuggestion;
  region?: Shape;
  /** The day on which something else is due there. Null when nothing is. */
  until: ISODate | null;
}

/**
 * What could go on some ground soon after it is free, the best first. These are the suggestions on the
 * page of the bed, in the same order, but for those that would leave the ground bare for weeks: here
 * they would read as something to do now.
 */
export function whatFits({ of, from, gone = [], dropped }: FreeGround, plot: Plot): Fitting[] {
  const { records, crops, items, drafted, frost, today } = plot;
  if (of.bedId === null) return [];
  const input = {
    crops,
    items,
    packets: records.seedPackets,
    records: dropped
      ? { ...records, plantings: records.plantings.filter(({ id }) => id !== dropped) }
      : records,
    frost,
    today,
    ...(drafted && { drafted }),
    gone: new Set(gone),
  };
  const found = suggestForBed(of.bedId, from, input, crops.length, {
    ...(of.region && { region: of.region }),
    isFor: ({ dated: { plan } }, gap) => {
      const inGround = (plan.plantOut ?? plan.sowDirect)?.from;
      return !inGround || inGround <= addDays(gap.from, LONG_WAIT_DAYS);
    },
  });
  // Something else has the ground first.
  if (!found || found.gap.from > later(from, today)) return [];
  const region = partOf(of.region, found.gap);
  const { until } = found.gap;
  return found.suggestions.map((crop) => ({ crop, until, ...(region && { region }) }));
}

/** More than this of some ground is all of it. */
const NEARLY_ALL = 0.98;

/** The ground of the crop before, or as much of it as is free. Undefined for all of the bed. */
function partOf(region: Shape | undefined, { ground, share }: Gap): Shape | undefined {
  if (!region) return share >= NEARLY_ALL ? undefined : ground;
  if (overlapFraction(region, ground) >= NEARLY_ALL) return region;
  if (region.type !== 'rect') return ground;
  const x = Math.max(region.x, ground.x);
  const y = Math.max(region.y, ground.y);
  const w = Math.min(region.x + region.w, ground.x + ground.w) - x;
  const h = Math.min(region.y + region.h, ground.y + ground.h) - y;
  return w > 0 && h > 0 ? { type: 'rect', x, y, w, h } : ground;
}

/** Young plants from a shop, for which nobody has to have seed. */
const BOUGHT: ReadonlySet<string> = new Set(['plants', 'autumn-plants']);

export const isGreenManure = ({ crop: { crop } }: Fitting): boolean =>
  crop.category === 'green-manure';

/** Out again soon, so that it fits in before something that is planned. */
export function isQuick({ crop: { dated } }: Fitting): boolean {
  const { plan } = dated;
  const ground = plan.plantOut ?? plan.sowDirect;
  return Boolean(
    ground && plan.clear && daysBetween(ground.from, midday(plan.clear)) <= QUICK_DAYS,
  );
}

/** Another crop, in place of what it `drops`, before what follows, or on ground that is just free. */
export function growInstead(
  fits: Fitting,
  like: Planting,
  plot: Pick<Plot, 'records'>,
  { drops, isBefore = false }: { drops?: string[]; isBefore?: boolean },
): Option {
  const { crop, methodId, dated } = fits.crop;
  const create = sownIn(fits, like.bedId as string, plot);
  const noun = cropNoun(crop);
  const isGreen = crop.category === 'green-manure';
  const title = isBefore ? `Fit in some ${noun} first` : `Grow some ${noun} there`;
  return {
    kind: isGreen ? 'green-manure' : drops ? 'swap-crop' : 'catch-crop',
    title: drops ? `Grow ${noun} there instead` : title,
    bedId: like.bedId as string,
    changes: [],
    ...(drops && { drops }),
    create,
    reasons: isGreen
      ? [{ kind: 'text', text: 'It feeds the soil and keeps weeds down until the next crop' }]
      : [
          ...(BOUGHT.has(methodId)
            ? [{ kind: 'text' as const, text: 'With young plants from a shop' }]
            : []),
          ...(create.length > 1
            ? [{ kind: 'text' as const, text: `Sown ${create.length} times, as on your grow list` }]
            : []),
          ...picking(crop, dated.plan),
        ],
  };
}

/**
 * What becomes of a suggestion: as many plants and repeat sowings as the grow list asks for, as far as
 * there is room and time for them, or all the ground for a crop that is not on it.
 */
function sownIn(
  { crop: suggestion, region, until }: Fitting,
  bedId: string,
  { records }: Pick<Plot, 'records'>,
): NonNullable<PlanAdjustment['create']> {
  const { crop, variety, varietyName, item, packet, methodId, window, sowings } = suggestion;
  const about = {
    cropId: crop.id,
    methodId,
    bedId,
    ...(variety && { varietyId: variety.id }),
    ...(varietyName && { varietyName }),
    ...(packet && { seedPacketId: packet.id }),
  };
  const bed = records.beds.find(({ id }) => id === bedId);
  if (!item || !bed) return [{ ...about, ...(region && { region }), window }];

  const setting = {
    spacing: spacingOf(withVariety(crop, variety)),
    layout: usualLayout(crop),
    amount: groundFor(crop, item, records.plot.household),
  };
  const ground = region ?? localBedShape(bed.shape);
  const free = {
    freeCm2: area(ground),
    freeFraction: region ? 0 : 1,
    largest: ground.type === 'rect' ? ground : largestFreeRect(ground, []),
  };
  const inTime = sowings.filter(
    ({ plan: { clear } }, i) => i === 0 || !until || !clear || clear.to <= until,
  );
  const plotsFor = (times: number) => allot(free, times, bed, setting).plots;
  let plots = plotsFor(inTime.length);
  // Fewer sowings are better than some without a plant.
  while (plots.length > 1 && plots.some(({ fit }) => fit.count === 0)) {
    plots = plotsFor(plots.length - 1);
  }
  const start = firstStage(methodOf(crop, methodId));
  return plots.map(({ region: own, fit }, i) => ({
    ...about,
    ...(own && { region: own }),
    window: inTime[i]?.plan[start] ?? window,
    ...(fit.pattern !== 'scatter' && { plants: fit.count, rowDirectionDeg: fit.rowDirectionDeg }),
    growItemId: item.id,
  }));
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
