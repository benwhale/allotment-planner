/** Every job on the plot: from the plantings, the soil, the trees and the user's own list. */
import { conditionTasks } from '../condition';
import { addDays } from '../dates';
import { AIR_FROST_C, frostOutlook } from '../frost';
import { area, overlapFraction } from '../geometry';
import {
  cropNoun,
  expectationOf,
  frostUnderCover,
  harvestWords,
  isAskingAfter,
  isLifted,
  isPerennial,
  overKey,
  type TaskContext,
  tasksForPlanting,
  tasksForTree,
  withHarvests,
  withVariety,
} from '../schedule';
import { later } from '../schedule/anchors';
import { isInBed } from '../schedule/reflow';
import { companyOf, fitOf, hostOf, type Standing, standing } from '../sharing';
import {
  growTogether,
  supportCanes,
  supportJobs,
  supportNeeds,
  supportOf,
  supportPieces,
} from '../spacing';
import type {
  Amendment,
  Bed,
  Cover,
  Crop,
  CustomTask,
  FrostDates,
  FrostSettings,
  Harvest,
  ISODate,
  Planting,
  Task,
  Tree,
  Variety,
  WeatherDay,
} from '../types';
import { customJobs } from './custom';
import { asForeseen, type Forecasts } from './foreseen';

/** The library, with the user's own crops in it. `Catalogue` fits. */
export interface CropLibrary {
  crop: (cropId: string) => Crop | undefined;
  variety: (cropId: string, varietyId: string | undefined) => Variety | undefined;
}

export interface PlotRecords {
  beds: readonly Bed[];
  plantings: readonly Planting[];
  trees: readonly Tree[];
  harvests: readonly Harvest[];
  amendments: readonly Amendment[];
  customTasks: readonly CustomTask[];
}

export interface PlotOutlook {
  library: CropLibrary;
  today: ISODate;
  /** The plot's own dates, before any cover. */
  frost: FrostDates;
  frostSettings?: FrostSettings | undefined;
  /** Without it nothing waits for the weather. */
  weather?: readonly WeatherDay[] | undefined;
  /** The hour now at the plot. */
  hour?: number | undefined;
  /** Without them the first pickings are expected as planned. */
  forecasts?: Forecasts | undefined;
}

/** A planting with all that its dates depend on where it stands. */
export interface Placed {
  /** With its harvest log folded in. */
  planting: Planting;
  cover: Cover;
  ctx: TaskContext & Standing['ctx'];
}

/** Leaves out plantings whose crop is no longer in the library. */
export function placePlantings(
  { beds, plantings, harvests }: Pick<PlotRecords, 'beds' | 'plantings' | 'harvests'>,
  { library, frost, ...outlook }: PlotOutlook,
): Placed[] {
  const bedOf = new Map(beds.map((bed) => [bed.id, bed]));
  const picked = latestPicking(harvests);
  const placed = plantings.flatMap((row): Placed[] => {
    const crop = library.crop(row.cropId);
    if (!crop) return [];
    const cover = bedOf.get(row.bedId ?? '')?.cover ?? 'open';
    const ctx: Placed['ctx'] = {
      ...outlook,
      crop,
      variety: library.variety(row.cropId, row.varietyId),
      frost: frostUnderCover(frost, cover),
      bed: { cover },
      lastPicked: picked.get(row.id),
    };
    return [{ planting: withHarvests(row, harvests), cover, ctx }];
  });
  return placed.map((one) => {
    // What a crop among another has to wait for goes by the dates of that other one.
    const host = hostOf(one, placed);
    const company = host && companyOf(one, host);
    const ctx = { ...one.ctx, company };
    const bed = bedOf.get(one.planting.bedId ?? '');
    const putUp = bed && putUpFor({ ...one, ctx }, bed, placed);
    return { ...one, ctx: { ...ctx, putUp, wantedFrom: nextThere(one, placed)?.date } };
  });
}

/** A plan that is later than this is not waiting for its ground any more. */
const MISSED_DAYS = 28;

/** What is to go in next where a crop stands now, and on which day. */
function nextThere(
  { planting, ctx }: Placed,
  all: readonly Placed[],
): { cropId: string; date: ISODate } | undefined {
  if (!planting.bedId) return undefined;
  return all
    .filter(({ planting: next }) => {
      if (next === planting || next.bedId !== planting.bedId || next.failed) return false;
      if (next.actual.plantOut || next.actual.sowDirect || next.actual.clear) return false;
      return isInTheWay(next, planting);
    })
    .flatMap(({ planting: { plan, cropId } }) => {
      const date = (plan.plantOut ?? plan.sowDirect)?.from;
      return date ? [{ cropId, date }] : [];
    })
    .filter(({ date }) => date > addDays(ctx.today, -MISSED_DAYS))
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(0);
}

/** Whether two plantings of one bed cannot both have the ground they are given. */
function isInTheWay(one: Planting, other: Planting): boolean {
  if (growTogether(one, other)) return false;
  const [mine, theirs] = [one.region, other.region];
  return !mine || !theirs || overlapFraction(mine, theirs) > 0.1;
}

/**
 * Asks what became of the crops that stand, by the records, where something has just gone in. Only of
 * those that were ready to be picked: what is still young may well share the ground on purpose. More
 * of the same crop is a row beside it.
 */
export function askWhatMadeWay(
  started: readonly string[],
  placed: readonly Placed[],
  /** The day on which it went in. */
  on: ISODate,
): Task[] {
  const went = placed.filter(({ planting }) => started.includes(planting.id));
  return placed.flatMap(({ planting, ctx }): Task[] => {
    const { crop } = ctx;
    const { id, bedId, actual, failed, cropId } = planting;
    if (!bedId || failed || actual.clear || isPerennial(crop)) return [];
    if (actual.lastHarvest && isLifted(crop)) return [];
    const isReplaced = went.some(
      ({ planting: next }) =>
        next.id !== id &&
        next.bedId === bedId &&
        next.cropId !== cropId &&
        isInTheWay(next, planting),
    );
    if (!isReplaced) return [];
    const e = expectationOf(planting, ctx);
    const ready = e.get('firstHarvest')?.expected.from;
    // One that was over long ago is not asked after any more.
    if (!isInBed(e) || e.gone || !ready || ready > on) return [];
    return [
      {
        key: overKey(id),
        kind: isLifted(crop) ? 'harvest' : 'clear',
        plantingId: id,
        bedId,
        title: `What became of the ${cropNoun(crop)}?`,
        window: { from: ready, to: on },
        reasons: [],
        action: { stage: isLifted(crop) ? 'lastHarvest' : 'clear' },
      },
    ];
  });
}

/** What goes up to hold a planting, by where its plants stand. */
function putUpFor(one: Placed, bed: Bed, all: readonly Placed[]): TaskContext['putUp'] {
  const { planting, ctx } = one;
  const crop = withVariety(ctx.crop, ctx.variety);
  const support = supportOf(planting, crop, ctx.company?.way === 'climbs');
  if (!supportJobs(support)) return undefined;
  const mates = all.filter((other) => growTogether(other.planting, planting));
  const fit = fitOf(standingOf(one), bed, mates.map(standingOf));
  return {
    pieces: supportPieces(support, fit).length,
    needs: supportNeeds(support, fit, crop),
    canes: supportCanes(support, fit, crop),
  };
}

const standingOf = ({ planting, ctx }: Placed) => standing(planting, ctx);

/** All of them, done or not and however far ahead. `agenda` picks what to show. */
export function plotTasks(records: PlotRecords, outlook: PlotOutlook): Task[] {
  const { beds, plantings, trees, harvests, amendments, customTasks } = records;
  const { library, today } = outlook;
  const placed = placePlantings(records, outlook);
  const planted = placed.flatMap((one) => {
    const { planting, ctx } = one;
    const tasks = tasksForPlanting(planting, ctx);
    const bed = beds.find(({ id }) => id === planting.bedId);
    const forecast = outlook.forecasts?.get(planting.id);
    const isAhead = forecast && forecast.lastHarvest.to >= today;
    const next = nextThere(one, placed);
    const known = tasks
      .map((task) =>
        isAhead ? notLiftedYet(task, planting, ctx) : askedAfter(task, forecast?.lastHarvest.to),
      )
      .map((task) => (next && isLifted(ctx.crop) ? makingWay(task, next, today) : task));
    // A tunnel or a frame stays what it is with a net inside.
    return bed && !isBuilt(bed.cover) && fills(planting, bed) ? known.map(coversBed) : known;
  });
  const picked = latestPicking(harvests);
  const ended = latestPicking(harvests.filter((h) => h.final));
  const orchard = trees.flatMap((tree) => {
    const crop = tree.cropId ? library.crop(tree.cropId) : undefined;
    const log = { picked: picked.get(tree.id) ?? null, ended: ended.get(tree.id) ?? null };
    return crop ? tasksForTree(tree, crop, today, log) : [];
  });
  const soil = conditionTasks({ beds, plantings, amendments, crops: library.crop }, today);
  const { forecasts } = outlook;
  const growing = [...planted, ...orchard].map((t) => (forecasts ? asForeseen(t, forecasts) : t));
  return [...onFrostyNights(growing, outlook), ...soil, ...customJobs(customTasks, today)];
}

/**
 * When its time is up, the schedule takes a crop that nobody has logged lifting for one that has
 * been eaten. While the forecast has it last until today or longer, it is still in the ground.
 */
function notLiftedYet(task: Task, { id, actual }: Planting, { crop }: TaskContext): Task {
  const isAll = isAskingAfter(task) && isLifted(crop) && !actual.firstHarvest;
  if (!isAll) return task;
  const { readyWhen } = crop.harvest;
  return {
    ...task,
    key: `${id}:firstHarvest`,
    title: `${harvestWords(crop).verb} ${cropNoun(crop)}`,
    reasons: readyWhen ? [{ kind: 'text', text: readyWhen }] : [],
    action: { stage: 'firstHarvest' },
  };
}

/** Until the last day of the forecast the harvest was on offer, so the question is no older. */
const askedAfter = (task: Task, last: ISODate | undefined): Task =>
  isAskingAfter(task) && last
    ? { ...task, window: { ...task.window, to: later(task.window.to, last) } }
    : task;

/** From so many days before the next crop goes in, whoever lifts one hears that it is waiting. */
const MAKES_WAY_DAYS = 28;

/** What is lifted has to be out of the ground before the next crop can go there. */
function makingWay(task: Task, next: { cropId: string; date: ISODate }, today: ISODate): Task {
  if (task.kind !== 'harvest' || next.date > addDays(today, MAKES_WAY_DAYS)) return task;
  return { ...task, reasons: [...task.reasons, { kind: 'follow-on', ...next }] };
}

const isBuilt = (cover: Bed['cover']) => cover !== 'open' && cover !== 'mesh' && cover !== 'fleece';

/** Whether next to nothing else has room in the bed. */
const fills = ({ region }: Planting, bed: Bed): boolean =>
  !region || area(region) >= area(bed.shape) * 0.8;

/** Covering a crop that has the bed to itself covers the bed, and water and frost go by that. */
function coversBed(task: Task): Task {
  const [cover] = /(?<=:protect:)(fleece|mesh|cloche)$/.exec(task.key) ?? [];
  return cover ? { ...task, action: { cover: cover as 'fleece' | 'mesh' | 'cloche' } } : task;
}

/** One of the jobs in the library that are for frosty nights only. */
export const isForFrost = ({ kind, title }: Pick<Task, 'kind' | 'title'>): boolean =>
  (kind === 'care' || kind === 'tree-care') && /\bfrosty?\b/i.test(title);

/**
 * Jobs such as 'Protect blossom from frost' stand in the library for a whole season. They are worth
 * a line only when a frost is coming, and then once for each frost: tonight, or tomorrow night.
 * Without a forecast they stay as they are.
 */
function onFrostyNights(
  tasks: readonly Task[],
  { weather, today, hour, frostSettings }: PlotOutlook,
): Task[] {
  if (!weather?.some((day) => day.date > today)) return [...tasks];
  const nights = frostOutlook(weather, today, {
    ...(hour !== undefined && { hour }),
    ...(frostSettings && { frost: frostSettings }),
  }).filter((night) => night.date > today && night.date <= addDays(today, 2));
  return tasks.flatMap((task) => {
    if (!isForFrost(task)) return [task];
    const { from, to } = task.window;
    // Cold air has to reach a branch, while flowers near the ground are caught by a ground frost.
    const night = nights.find(
      ({ date, tMinC }) =>
        date > from && date <= addDays(to, 1) && (!task.treeId || tMinC <= AIR_FROST_C),
    );
    if (!night) return [];
    const evening = addDays(night.date, -1);
    return {
      ...task,
      key: `${task.key}:${night.date}`,
      window: { from: today, to: evening },
      reasons: [...night.reasons, ...task.reasons],
    };
  });
}

/** The day of the latest harvest from each planting and each tree, by id. */
export function latestPicking(harvests: readonly Harvest[]): Map<string, ISODate> {
  const latest = new Map<string, ISODate>();
  for (const { plantingId, treeId, date } of harvests) {
    const id = plantingId ?? treeId ?? '';
    if (date > (latest.get(id) ?? '')) latest.set(id, date);
  }
  return latest;
}
