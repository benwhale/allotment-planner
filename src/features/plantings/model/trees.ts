/** Trees, which grow in a bed as much as what was planted there with the app. */
import { treesIn } from '@/domain/influences';
import { cropNoun, treeSeason } from '@/domain/schedule';
import { latestPicking } from '@/domain/tasks';
import type { Bed, Crop, DateWindow, Harvest, ISODate, Tree } from '@/domain/types';

export interface StandingTree {
  tree: Tree;
  /** What it bears. Undefined for an oak, or for a crop that the library does not have. */
  crop: Crop | undefined;
  /** When it is picked next, or now while that is open. */
  season: DateWindow | null;
}

/** What the trees of a plot are judged by. */
export interface Orchard {
  trees: readonly Tree[];
  harvests: readonly Harvest[];
  cropOf: (id: string) => Crop | undefined;
  today: ISODate;
}

/** The trees that stand in a bed, in the order in which they were put on the map. */
export function standingIn(
  bed: Pick<Bed, 'shape'>,
  { trees, harvests, cropOf, today }: Orchard,
): StandingTree[] {
  const ended = latestPicking(harvests.filter((h) => h.final));
  return treesIn(bed, trees).map((tree) => {
    const crop = tree.cropId ? cropOf(tree.cropId) : undefined;
    const log = { ended: ended.get(tree.id) ?? null };
    return { tree, crop, season: crop ? treeSeason(tree, crop, today, log) : null };
  });
}

/** 'apples', or the name of a tree that bears nothing. */
export const treeNoun = ({ tree, crop }: StandingTree): string =>
  crop ? cropNoun(crop) : tree.name;
