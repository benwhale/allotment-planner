/** What the plan has of a crop by now: on the grow list, in the beds, and on the trees. */

import { outlookFor } from '@/domain/grow-list';
import { currentPlan, type Placed, type PlanRows } from '@/domain/grow-list/season';
import type { Now } from '@/domain/grow-list/words';
import { treesIn } from '@/domain/influences';
import { firstStage, isPerennial, methodOf } from '@/domain/schedule';
import type { Bed, Crop, DateWindow, GrowItem, ISODate, Tree } from '@/domain/types';

/** The same with the trees, and where the beds are, to know which of them stand in one. */
export interface PlotRows extends PlanRows {
  beds: readonly Pick<Bed, 'id' | 'name' | 'shape'>[];
  trees: readonly Tree[];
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

/**
 * Looks up what there is of a crop for a season and those after it. What stands for years counts for
 * as long as it stands.
 */
export function planLookup(
  rows: PlotRows,
  cropOf: (id: string) => Crop | undefined,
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

/** When each lot of a crop is started: those on the list, and those that have a bed. */
export const startsOf = (
  crop: Crop,
  { items, placed }: Pick<InPlan, 'items' | 'placed'>,
  { frost, today }: Now,
): DateWindow[] => [
  ...items.map((item) => {
    const variety = crop.varieties.find(({ id }) => id === item.varietyId);
    return outlookFor({ crop, variety }, item, frost, today).start;
  }),
  ...placed.flatMap(({ row }) => row.plan[firstStage(methodOf(crop, row.methodId))] ?? []),
];

/** 'Bed 5', '3 beds', or nothing for a crop that is in none. */
export function bedsWords(placed: readonly Pick<Placed, 'bedName'>[]): string {
  const names = [...new Set(placed.flatMap(({ bedName }) => bedName ?? []))];
  return names.length > 1 ? `${names.length} beds` : (names[0] ?? '');
}
