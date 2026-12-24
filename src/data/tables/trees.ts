/**
 * Tree and hedge defaults. Each figure and its source is in
 * docs/research/03-weather-water-and-frost.md §3.2. Sizes are for grown trees that stand free, so
 * the user's own canopy on the map always wins.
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

/**
 * Rootstocks by the crop on them, smallest first, as nurseries name them. The width of an apple tree
 * is the RHS's. No source gives one for the others, so theirs is the usual distance between trees.
 */
export const rootstocks = {
  apple: {
    M27: tree(75, 2),
    M9: tree(135, 2),
    M26: tree(180),
    M116: tree(180),
    MM106: tree(200),
    MM111: tree(225),
    M25: tree(300),
  },
  pear: { 'Quince C': tree(140), 'Quince A': tree(180) },
  plum: {
    Pixy: tree(175),
    'VVA-1': tree(175),
    Wavit: tree(200),
    'St Julien A': tree(220),
    Brompton: tree(350),
  },
  cherry: { 'Gisela 5': tree(145), Colt: tree(260) },
} as const satisfies Record<string, Record<string, TreeDefaults>>;

/** What the rootstocks of a kind of tree are called. None for a tree that is not in the table. */
export function rootstocksOf(cropId: string | undefined): string[] {
  return cropId && Object.hasOwn(rootstocks, cropId)
    ? Object.keys(rootstocks[cropId as keyof typeof rootstocks])
    : [];
}

/** Any other fruit tree, or one with no rootstock given. */
export const fruitTree: TreeDefaults = tree(200);

export const softFruitBush: TreeDefaults = {
  canopyRadiusCm: 60,
  rootFactor: 1.5,
  kc: 0.9,
  leafSeason: ['04-01', '10-31'],
  interceptionFrac: 0.05,
};

/** Small trees have fewer leaves over each other, which drink a little less and let more through. */
function tree(canopyRadiusCm: number, rootFactor = 2.5): TreeDefaults {
  return {
    canopyRadiusCm,
    rootFactor,
    kc: canopyRadiusCm < 200 ? 0.95 : 1,
    leafSeason: APPLE_LEAF,
    interceptionFrac: canopyRadiusCm < 150 ? 0.1 : canopyRadiusCm < 200 ? 0.12 : 0.15,
  };
}

/** 'mm 106' and 'MM.106' are both MM106. */
const plain = (rootstock: string) => rootstock.toUpperCase().replace(/[^A-Z0-9]/g, '');

const byPlainName = new Map(
  Object.values(rootstocks)
    .flatMap((ofCrop): [string, TreeDefaults][] => Object.entries(ofCrop))
    .map(([name, defaults]) => [plain(name), defaults]),
);

/** The numbers to use for a tree, with its own root factor and evergreen flag applied. */
export function treeDefaults(
  t: Pick<Tree, 'rootstock' | 'rootFactor' | 'evergreen'>,
): TreeDefaults {
  const base = byPlainName.get(plain(t.rootstock ?? '')) ?? fruitTree;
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
  /**
   * Share of rain lost at the foot of the hedge, in leaf and without. It fades to nothing at one
   * hedge height from the middle.
   */
  interceptionFrac: number;
  bareInterceptionFrac: number;
  /** Assumed when the hedge has no height. */
  heightCm: number;
}

export function hedgeDefaults(hedge: Pick<Area, 'evergreen'>): HedgeDefaults {
  return {
    rootStripFactor: 2,
    kc: 1,
    leafSeason: hedge.evergreen ? ALL_YEAR : ['04-01', '11-30'],
    interceptionFrac: 0.34,
    bareInterceptionFrac: 0.29,
    heightCm: 180,
  };
}
