/** Plantings of the schedule engine's made-up crops, as this feature's tests need them. */
import { builtInCatalogue } from '@/data/crops';
import { editWindow } from '@/domain/schedule';
import { allCrops, aPlanting, frost, leek } from '@/domain/schedule/test-crops';
import type { Bed, Crop, ISODate, Planting, Rect } from '@/domain/types';
import type { Records } from './advice';
import { type Growing, type Grown, grownFrom } from './grown';

export const aBed: Pick<Bed, 'id' | 'shape' | 'cover' | 'use'> = {
  id: 'bed',
  shape: { type: 'rect', x: 40, y: 60, w: 300, h: 120 },
  cover: 'open',
  use: 'annual',
};

/** Leeks that take the whole bed, planned from the crop's calendar, unless told otherwise. */
export const aRow = (crop: Crop = leek, over: Partial<Planting> = {}): Planting => ({
  ...aPlanting(crop, over),
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 1,
  ...over,
});

export const growing = (today: string, over: Partial<Growing> = {}): Growing => ({
  catalogue: {
    crop: (id) => allCrops.find((c) => c.id === id),
    variety: (cropId, id) =>
      allCrops.find((c) => c.id === cropId)?.varieties.find((v) => v.id === id),
  },
  beds: [aBed],
  harvests: [],
  frost,
  today,
  ...over,
});

/** What is on record about the plot: nothing, unless told otherwise. */
export function recordsOn(today: string, over: Partial<Records> = {}): Records {
  const { catalogue, ...known } = growing(today);
  return {
    ...known,
    crops: catalogue.crop,
    plantings: [],
    amendments: [],
    problemLogs: [],
    around: { plot: { northBearingDeg: 0 }, trees: [], areas: [], structures: [] },
    ...over,
  };
}

export const aGrown = (
  today: string,
  crop: Crop = leek,
  over: Partial<Planting> = {},
  more: Partial<Growing> = {},
): Grown => grownFrom(aRow(crop, over), growing(today, more)) as Grown;

/** A single day, as the time for something. */
export const day = (date: ISODate) => ({ from: date, to: date });

/** The crop as the app has it in its library. */
export const libraryCrop = (id: string) => builtInCatalogue.crop(id) as Crop;

/** Most of the bed. */
export const mixGround: Rect = { type: 'rect', x: 0, y: 0, w: 240, h: 120 };

/** A planting from the library, on the same ground as the others unless told otherwise. */
export const onMixGround = (today: string, cropId: string, over: Partial<Planting> = {}): Grown =>
  aGrown(
    today,
    libraryCrop(cropId),
    { id: cropId, methodId: 'indoor-sow', region: mixGround, ...over },
    { catalogue: builtInCatalogue },
  );

/** Sweetcorn with climbing French beans and winter squash among it, all of them only planned, and well. */
export const threeSisters = (today: string): [corn: Grown, beans: Grown, squash: Grown] => [
  onMixGround(today, 'sweetcorn', {
    layout: 'block',
    plan: {
      sowIndoors: day('2027-05-01'),
      plantOut: day('2027-06-01'),
      firstHarvest: day('2027-08-20'),
      clear: day('2027-10-01'),
    },
  }),
  onMixGround(today, 'climbing-french-bean', {
    hostId: 'sweetcorn',
    methodId: 'direct-sow',
    plan: {
      sowDirect: day('2027-06-25'),
      firstHarvest: day('2027-09-01'),
      clear: day('2027-10-10'),
    },
  }),
  onMixGround(today, 'winter-squash', {
    hostId: 'sweetcorn',
    plan: {
      sowIndoors: day('2027-05-18'),
      plantOut: day('2027-06-22'),
      firstHarvest: day('2027-09-25'),
      clear: day('2027-10-20'),
    },
  }),
];

/** What is stored of plants that the user means to clear on a day. */
export function toBeCleared(
  day: ISODate,
  crop: Crop,
  actual: Planting['actual'],
): Partial<Planting> {
  const { planting, ctx } = aGrown('2026-12-24', crop, { plan: {}, actual });
  return { ...editWindow(planting, 'clear', { from: day, to: day }, ctx), actual };
}
