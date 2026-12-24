/** Made-up layouts for tests and developer pages. */
import type { Area, Bed, Plot, Structure, SyncMeta, Tree } from '../../domain/types';
import type { MapLayout, PlantLook } from '../types';

export const meta = (id: string): SyncMeta => ({
  id,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 0,
});

export const plotOf = (over: Partial<Plot> = {}): Plot => ({
  ...meta('plot'),
  name: 'Test plot',
  widthCm: 1500,
  heightCm: 800,
  northBearingDeg: 0,
  ground: 'grass',
  defaults: { soil: 'loam', wateringMethod: 'can', canLitres: 10, hoseLitresPerMin: 12 },
  ...over,
});

export const bedOf = (over: Partial<Bed> = {}): Bed => ({
  ...meta('bed'),
  plotId: 'plot',
  name: 'Bed 1',
  shape: { type: 'rect', x: 0, y: 0, w: 300, h: 120 },
  z: 0,
  use: 'annual',
  soil: 'loam',
  soilDepthCm: null,
  raised: false,
  cover: 'open',
  mulch: 'none',
  exposure: 'normal',
  slope: false,
  ...over,
});

export const treeOf = (over: Partial<Tree> = {}): Tree => ({
  ...meta('tree'),
  plotId: 'plot',
  name: 'Apple tree',
  x: 0,
  y: 0,
  canopyRadiusCm: 200,
  heightCm: 350,
  evergreen: false,
  ...over,
});

export const structureOf = (over: Partial<Structure> = {}): Structure => ({
  ...meta('structure'),
  plotId: 'plot',
  name: 'Shed',
  kind: 'shed',
  shape: { type: 'rect', x: 0, y: 0, w: 200, h: 150 },
  z: 0,
  ...over,
});

export const areaOf = (over: Partial<Area> = {}): Area => ({
  ...meta('area'),
  plotId: 'plot',
  kind: 'path',
  shape: { type: 'rect', x: 0, y: 0, w: 900, h: 60 },
  z: 0,
  ...over,
});

export const plantsOf = (over: Partial<PlantLook> = {}): PlantLook => ({
  plantingId: 'planting',
  bedId: 'bed',
  cropName: 'Leek',
  glyph: 'leek',
  colour: 'var(--leaf)',
  positions: [
    { x: 30, y: 30, row: 0 },
    { x: 60, y: 30, row: 0 },
  ],
  plantCm: 20,
  spreadCm: 20,
  stage: 3,
  seed: 7,
  ...over,
});

/** Rows may leave out anything that does not matter to the test. Ids default to `bed-0` and so on. */
export function layoutWith(
  rows: {
    plot?: Partial<Plot>;
    beds?: Partial<Bed>[];
    trees?: Partial<Tree>[];
    structures?: Partial<Structure>[];
    areas?: Partial<Area>[];
  } = {},
): MapLayout {
  return {
    plot: plotOf(rows.plot),
    beds: (rows.beds ?? []).map((r, i) => bedOf({ id: `bed-${i}`, name: `Bed ${i + 1}`, ...r })),
    trees: (rows.trees ?? []).map((r, i) => treeOf({ id: `tree-${i}`, ...r })),
    structures: (rows.structures ?? []).map((r, i) => structureOf({ id: `structure-${i}`, ...r })),
    areas: (rows.areas ?? []).map((r, i) => areaOf({ id: `area-${i}`, ...r })),
  };
}
