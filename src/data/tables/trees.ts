/**
 * Tree and hedge defaults from docs/research/03-weather-water-and-frost.md §3.2. Canopy sizes are
 * usual nursery guidance, so the user's own canopy on the map always wins.
 */
import type { Area, MonthDay, Tree } from '../../domain/types';

export interface TreeDefaults {
  canopyRadiusCm: number;
  /** Root radius = factor × canopy radius. */
  rootFactor: number;
  /** Crop coefficient in leaf. */
  kc: number;
  /** In leaf from and to. Evergreens use water all year. */
  leafSeason: readonly [MonthDay, MonthDay];
  /** Share of rain caught by the canopy in leaf, 0 to 1. */
  interceptionFrac: number;
}

const APPLE_LEAF = ['04-15', '11-05'] as const;
const ALL_YEAR = ['01-01', '12-31'] as const;

/** Apples by rootstock. */
export const rootstocks = {
  M27: tree(80, 2, 0.95, 0.1),
  M9: tree(120, 2, 0.95, 0.1),
  M26: tree(150, 2, 0.95, 0.12),
  MM106: tree(200, 2.5, 1, 0.15),
  MM111: tree(250, 2.5, 1, 0.15),
  M25: tree(350, 2.5, 1, 0.15),
} as const satisfies Record<string, TreeDefaults>;

/** Any other fruit tree: pear, plum, cherry, or an apple with no rootstock given. */
export const fruitTree: TreeDefaults = tree(200, 2.5, 1, 0.15);

export const softFruitBush: TreeDefaults = {
  canopyRadiusCm: 60,
  rootFactor: 1.5,
  kc: 0.9,
  leafSeason: ['04-01', '10-31'],
  interceptionFrac: 0.05,
};

function tree(
  canopyRadiusCm: number,
  rootFactor: number,
  kc: number,
  interceptionFrac: number,
): TreeDefaults {
  return { canopyRadiusCm, rootFactor, kc, leafSeason: APPLE_LEAF, interceptionFrac };
}

/** The numbers to use for a tree, with its own root factor and evergreen flag applied. */
export function treeDefaults(
  t: Pick<Tree, 'rootstock' | 'rootFactor' | 'evergreen'>,
): TreeDefaults {
  const key = t.rootstock?.trim().toUpperCase() ?? '';
  const base = Object.hasOwn(rootstocks, key)
    ? rootstocks[key as keyof typeof rootstocks]
    : fruitTree;
  return {
    ...base,
    rootFactor: t.rootFactor ?? base.rootFactor,
    leafSeason: t.evergreen ? ALL_YEAR : base.leafSeason,
  };
}

export interface HedgeDefaults {
  /** Root strip on each side = factor × height. */
  rootStripFactor: number;
  kc: number;
  leafSeason: readonly [MonthDay, MonthDay];
  /** Share of rain caught within `interceptionCm` of the hedge. */
  interceptionFrac: number;
  interceptionCm: number;
  /** Assumed when the hedge has no height. */
  heightCm: number;
}

export function hedgeDefaults(hedge: Pick<Area, 'evergreen'>): HedgeDefaults {
  return hedge.evergreen
    ? {
        rootStripFactor: 1.5,
        kc: 1,
        leafSeason: ALL_YEAR,
        interceptionFrac: 0.3,
        interceptionCm: 100,
        heightCm: 180,
      }
    : {
        rootStripFactor: 1.25,
        kc: 1,
        leafSeason: ['04-01', '11-30'],
        interceptionFrac: 0.2,
        interceptionCm: 50,
        heightCm: 180,
      };
}
