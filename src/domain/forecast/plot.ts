/** The forecast of everything on the plot that is still to be picked, all at once. */

import { expectationOf, isPerennial, treeSeason } from '../schedule';
import {
  latestPicking,
  type Placed,
  type PlotOutlook,
  type PlotRecords,
  placePlantings,
} from '../tasks/gather';
import type {
  ClimateStats,
  Crop,
  HarvestForecast,
  ISODate,
  MilestoneKey,
  Observation,
  Planting,
  ProblemLog,
  Tree,
} from '../types';
import { warmthOf } from '../weather';
import type { Signs } from './ending';
import { harvestForecast, seasonForecast } from './forecast';
import { learnRecords, learnSeason } from './learn';
import type { ForecastContext } from './pace';

export interface ForecastRecords
  extends Pick<PlotRecords, 'beds' | 'plantings' | 'trees' | 'harvests'> {
  observations: readonly Observation[];
  problemLogs: readonly ProblemLog[];
}

export interface ForecastOutlook extends PlotOutlook {
  climate?: ClimateStats | null | undefined;
}

/** A planting with everything that its forecast goes by. */
export interface Foreseen {
  planting: Planting;
  cover: Placed['cover'];
  ctx: ForecastContext;
  signs: Signs;
  /** Null when there is nothing to wait for. */
  forecast: HarvestForecast | null;
  /** What it would be if somebody saw this today. */
  ifSeen: (key: MilestoneKey) => HarvestForecast | null;
}

export interface ForeseenTree {
  tree: Tree;
  crop: Crop;
  signs: Signs;
  forecast: HarvestForecast;
  ifSeen: Foreseen['ifSeen'];
}

export interface PlotForecasts {
  plantings: Foreseen[];
  trees: ForeseenTree[];
  /** By the id of the planting or the tree. */
  of: ReadonlyMap<string, HarvestForecast>;
}

export function plotForecasts(records: ForecastRecords, outlook: ForecastOutlook): PlotForecasts {
  const { trees, harvests, observations, problemLogs } = records;
  const { climate, weather = [], today, library } = outlook;
  const warmth = warmthOf(weather, climate, today);
  const placed = placePlantings(records, outlook).map(({ planting, cover, ctx }) => ({
    planting,
    cover,
    ctx: { ...ctx, warmth, cover } as ForecastContext,
  }));
  const recordOf = learnRecords(placed);

  const cropsBeside = ({ bedId, cropId }: Planting, date: ISODate) =>
    placed
      .filter(({ planting }) => planting.bedId === bedId && planting.cropId !== cropId)
      .filter(({ planting, ctx }) => {
        const over = planting.actual.clear;
        const since = inBedSince(planting, ctx);
        return (!over || date <= over) && (!since || date >= since);
      })
      .map(({ ctx }) => ctx.crop);
  const plantings = placed.map(({ planting, cover, ctx }): Foreseen => {
    const { crop, variety } = ctx;
    const isOurs = (row: { plantingId?: string | undefined }) => row.plantingId === planting.id;
    const signs = {
      observations: observations.filter(isOurs),
      harvests: harvests.filter(isOurs),
      problems: problemLogs.filter(
        (log) => isOurs(log) || isInItsBed(log, planting, ctx, cropsBeside(planting, log.date)),
      ),
    };
    const record = isPerennial(crop)
      ? learnSeason({ crop, variety, ...signs }, today)
      : recordOf(crop.id);
    const known = { ...ctx, record };
    const forecastWith = (all: Signs) => harvestForecast(planting, all, known);
    const ifSeen: Foreseen['ifSeen'] = (key) => forecastWith(withSighting(signs, key, today));
    return { planting, cover, ctx: known, signs, forecast: forecastWith(signs), ifSeen };
  });

  const ended = latestPicking(harvests.filter((h) => h.final));
  const orchard = trees.flatMap((tree): ForeseenTree[] => {
    const crop = tree.cropId ? library.crop(tree.cropId) : undefined;
    const season = crop && treeSeason(tree, crop, today, { ended: ended.get(tree.id) ?? null });
    if (!crop || !season) return [];
    const signs = {
      observations: observations.filter((o) => o.treeId === tree.id),
      harvests: harvests.filter((h) => h.treeId === tree.id),
      problems: [],
    };
    const { frost, frostSettings } = outlook;
    const record = learnSeason({ crop, ...signs }, today);
    const ctx = { crop, today, frost, frostSettings, weather, warmth, record };
    const forecastWith = (all: Signs) => ({
      treeId: tree.id,
      ...seasonForecast(season, all, ctx),
    });
    const ifSeen: Foreseen['ifSeen'] = (key) => forecastWith(withSighting(signs, key, today));
    return [{ tree, crop, signs, forecast: forecastWith(signs), ifSeen }];
  });

  const all = [...plantings, ...orchard].flatMap(({ forecast }) => forecast ?? []);
  return {
    plantings,
    trees: orchard,
    of: new Map(all.map((f) => [f.plantingId ?? f.treeId ?? '', f])),
  };
}

/** A problem that was logged for the bed is about whatever stood in it then and can have it. */
function isInItsBed(
  log: ProblemLog,
  planting: Planting,
  ctx: ForecastContext,
  beside: readonly Crop[],
): boolean {
  if (log.plantingId || !log.bedId || log.bedId !== planting.bedId) return false;
  if (log.problemId) {
    if (!ctx.crop.problems.some(({ problemId }) => problemId === log.problemId)) return false;
  } else if (!isNamed(log.title, ctx.crop) && beside.some((crop) => isNamed(log.title, crop))) {
    return false;
  }
  const since = inBedSince(planting, ctx);
  return since === undefined || log.date >= since;
}

function inBedSince(planting: Planting, ctx: ForecastContext): ISODate | undefined {
  const e = expectationOf(planting, ctx);
  return (e.get('plantOut') ?? e.get('sowDirect'))?.expected.from;
}

/** These say little without the word before them: 'French bean', 'sprouting broccoli'. */
const GENERAL = new Set(['bean', 'cabbage']);

/** 'Lettuce downy mildew' names a lettuce of either kind, and 'Mildew on the peas' the peas. */
function isNamed(title: string, crop: Crop): boolean {
  const words = title.toLowerCase().match(/[a-z]+/g) ?? [];
  const stem = (word: string) => word.replace(/(o|sh|ch)es$/, '$1').replace(/s$/, '');
  const [noun = ''] = [...crop.name.toLowerCase().split(/[,(]/)];
  const names = [...(noun.match(/[a-z]+/g) ?? [])].map(stem).filter((w) => w.length > 2);
  const main = GENERAL.has(names.at(-1) ?? '') ? names : names.slice(-1);
  return words.map(stem).some((word) => main.includes(word));
}

/** The same signs, and one more: somebody sees this today. */
function withSighting(signs: Signs, milestone: MilestoneKey, date: ISODate): Signs {
  const seen: Observation = {
    id: 'if-seen',
    date,
    milestone,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    rev: 0,
  };
  return { ...signs, observations: [...signs.observations, seen] };
}
