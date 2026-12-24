/** A small made-up plot for the tests of this folder. */
import { addDays } from '../dates';
import { aDay, allCrops, apple, frost } from '../schedule/test-crops';
import type { Bed, Harvest, Planting, Tree, WeatherDay } from '../types';
import type { CropLibrary, PlotOutlook, PlotRecords } from './gather';
import type { PlotNames } from './names';

const crops = [...allCrops, apple];

export const library: CropLibrary = {
  crop: (id) => crops.find((crop) => crop.id === id),
  variety: () => undefined,
};

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };

export const aBed = (id: string, over: Partial<Bed> = {}): Bed => ({
  ...meta,
  id,
  plotId: 'plot',
  name: `Bed ${id}`,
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

export const aTree = (id: string, over: Partial<Tree> = {}): Tree => ({
  ...meta,
  id,
  plotId: 'plot',
  name: 'Apple tree',
  cropId: 'apple',
  x: 0,
  y: 0,
  canopyRadiusCm: 150,
  heightCm: 300,
  evergreen: false,
  ...over,
});

export const aRow = (planting: Omit<Planting, keyof typeof meta>): Planting => ({
  ...meta,
  ...planting,
});

export const aHarvest = (over: Partial<Harvest>): Harvest => ({
  ...meta,
  id: `harvest-${over.date}`,
  date: '2027-06-01',
  quantity: { kind: 'rough', size: 'bowl' },
  ...over,
});

export const records = (over: Partial<PlotRecords> = {}): PlotRecords => ({
  beds: [aBed('1'), aBed('2')],
  plantings: [],
  trees: [],
  harvests: [],
  amendments: [],
  customTasks: [],
  ...over,
});

export const outlook = (over: Partial<PlotOutlook> & Pick<PlotOutlook, 'today'>): PlotOutlook => ({
  library,
  frost,
  ...over,
});

/** A mild week, apart from the mornings that are named. */
export const forecast = (today: string, minC: Record<string, number> = {}): WeatherDay[] =>
  Array.from({ length: 8 }, (_, i) => {
    const date = addDays(today, i);
    return aDay(date, { kind: 'forecast', tMinC: minC[date] ?? 9, soilTemp6cmC: 14 });
  });

/** What the plot calls things, for the plantings and trees of these records. */
export const namesOf = ({ beds, plantings, trees }: PlotRecords): PlotNames => ({
  bed: (id) => beds.find((bed) => bed.id === id)?.name,
  tree: (id) => trees.find((tree) => tree.id === id)?.name,
  crop: ({ plantingId, treeId }) =>
    library.crop(
      plantings.find((p) => p.id === plantingId)?.cropId ??
        trees.find((tree) => tree.id === treeId)?.cropId ??
        '',
    ),
});
