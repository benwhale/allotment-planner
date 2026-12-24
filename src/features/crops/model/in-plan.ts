/** What the plan has of a crop by now: on the grow list, in the beds, and on the trees. */
import { plantedItems, seasonFor } from '@/domain/grow-list';
import { treesIn } from '@/domain/influences';
import { formatRange } from '@/domain/reasons';
import {
  expectationOf,
  isPerennial,
  methodOf,
  type ScheduleContext,
  stageWords,
  statusOf,
} from '@/domain/schedule';
import type { Bed, Crop, GrowItem, ISODate, Planting, Tree, Variety } from '@/domain/types';
import { small } from './words';

export interface PlanRows {
  items: readonly GrowItem[];
  plantings: readonly Planting[];
  beds: readonly Pick<Bed, 'id' | 'name'>[];
}

/** The same with the trees, and where the beds are, to know which of them stand in one. */
export interface PlotRows extends PlanRows {
  beds: readonly Pick<Bed, 'id' | 'name' | 'shape'>[];
  trees: readonly Tree[];
}

type CropLookup = (id: string) => Crop | undefined;

/** A planting of the crop, with the name of its bed if it has one. */
export interface Placed {
  row: Planting;
  bedName: string | null;
}

/** A tree that bears the crop, with the name of the bed that it stands in, if it is in one. */
export interface Standing {
  tree: Tree;
  bedName: string | null;
}

export interface InPlan {
  /** On the list, with nothing planted for them yet. */
  items: GrowItem[];
  /** Left on the list from a season that is over, until they are taken off or given another. */
  over: GrowItem[];
  placed: Placed[];
  trees: Standing[];
}

/** One that is not over, with the growing season that it is for, or the first of them. */
export interface Current extends Placed {
  crop: Crop;
  season: number;
}

/** The crops on the list that have no planting yet, and the plantings that are not over. */
export function currentPlan(
  { items, plantings, beds }: PlanRows,
  cropOf: CropLookup,
  today: ISODate,
): { items: GrowItem[]; placed: Current[] } {
  const planted = plantedItems(plantings);
  const names = new Map(beds.map(({ id, name }) => [id, name]));
  return {
    items: items.filter(({ id }) => !planted.has(id)),
    placed: plantings.flatMap((row) => {
      const crop = cropOf(row.cropId);
      if (!crop || ['cleared', 'failed'].includes(statusOf(row, today, crop))) return [];
      const bedName = names.get(row.bedId ?? '') ?? null;
      return { row, bedName, crop, season: seasonFor(crop, row) };
    }),
  };
}

/**
 * Looks up what there is of a crop for a season and those after it. What stands for years counts for
 * as long as it stands.
 */
export function planLookup(
  rows: PlotRows,
  cropOf: CropLookup,
  today: ISODate,
): (cropId: string, season: number) => InPlan {
  const { items, placed } = currentPlan(rows, cropOf, today);
  const { beds, trees } = rows;
  return (cropId, season) => {
    const listed = items.filter((item) => item.cropId === cropId);
    return {
      items: listed.filter(({ seasonYear }) => seasonYear >= season),
      over: listed.filter(({ seasonYear }) => seasonYear < season),
      placed: placed.filter(
        (p) => p.crop.id === cropId && (isPerennial(p.crop) || p.season >= season),
      ),
      trees: trees
        .filter((tree) => tree.cropId === cropId)
        .map((tree) => {
          const bed = beds.find(({ shape }) => treesIn({ shape }, [tree]).length > 0);
          return { tree, bedName: bed?.name ?? null };
        }),
    };
  };
}

/** 'Bed 5', '3 beds', or nothing for a crop that is in none. */
export function bedsWords(placed: readonly Pick<Placed, 'bedName'>[]): string {
  const names = [...new Set(placed.flatMap(({ bedName }) => bedName ?? []))];
  return names.length > 1 ? `${names.length} beds` : (names[0] ?? '');
}

/** 'Planned: sow outdoors 1 to 7 May.' until something is done, and then 'Growing now.' */
export function placedWords(row: Planting, ctx: ScheduleContext): string {
  const { crop, today } = ctx;
  if (statusOf(row, today, crop, ctx.variety) !== 'planned') return 'Growing now.';
  const { next, lapsed } = expectationOf(row, ctx);
  if (lapsed || !next) return 'Planned, and never started.';
  const { todo } = stageWords(next.stage, crop, methodOf(crop, row.methodId));
  return `Planned: ${small(todo)} ${formatRange(next.due)}.`;
}

/** The variety that a crop on the list or in a bed has, whether the library knows it or not. */
export const varietyNameOf = (
  { varietyId, varietyName }: Pick<GrowItem, 'varietyId' | 'varietyName'>,
  variety: Variety | undefined,
): string | undefined => (varietyId ? (variety?.name ?? varietyName) : varietyName);
