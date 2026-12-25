/**
 * How tall things usually are and how much sun they stop, used when the map does not say.
 * All rows are estimates: no source gives figures for allotment structures.
 */
import type { Area, Structure } from '../../domain/types';

export interface ShadeDefaults {
  heightCm: number;
  /** Share of direct sun stopped, 0 to 1. Glass and film let most of it through. */
  opacity: number;
}

export const structureShade: Record<Structure['kind'], ShadeDefaults> = {
  shed: { heightCm: 220, opacity: 1 },
  greenhouse: { heightCm: 210, opacity: 0.2 },
  polytunnel: { heightCm: 210, opacity: 0.25 },
  coldframe: { heightCm: 40, opacity: 0.2 },
  compost: { heightCm: 100, opacity: 1 },
  waterbutt: { heightCm: 100, opacity: 1 },
  tap: { heightCm: 0, opacity: 0 },
  fruitcage: { heightCm: 200, opacity: 0.1 },
  bench: { heightCm: 80, opacity: 0.5 },
  gate: { heightCm: 0, opacity: 0 },
  stump: { heightCm: 0, opacity: 0 },
  other: { heightCm: 0, opacity: 1 },
};

/** Areas that stand up from the ground. Everything else is flat. */
export const areaShade: Partial<Record<Area['kind'], ShadeDefaults>> = {
  hedge: { heightCm: 180, opacity: 0.95 },
  fence: { heightCm: 180, opacity: 1 },
};

/** Trees and deciduous hedges let more light through when they are bare. */
export const foliage = { inLeaf: 0.75, bare: 0.3 } as const;

/**
 * How high up the crown of a tree starts, because low sun passes under it: at about a quarter of its
 * height, which is the 75 cm of clear stem of a bush tree 3 m high, but never above the 2 m of a
 * standard (https://www.rhs.org.uk/fruit/fruit-trees/choosing-the-best).
 */
export const crownBaseCm = (treeHeightCm: number): number => Math.min(treeHeightCm / 4, 200);
