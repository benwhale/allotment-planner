/** Plantings of the schedule engine's made-up crops, as this feature's tests need them. */
import { editWindow } from '@/domain/schedule';
import { allCrops, aPlanting, frost, leek } from '@/domain/schedule/test-crops';
import type { Bed, Crop, ISODate, Planting } from '@/domain/types';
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

export const aGrown = (
  today: string,
  crop: Crop = leek,
  over: Partial<Planting> = {},
  more: Partial<Growing> = {},
): Grown => grownFrom(aRow(crop, over), growing(today, more)) as Grown;

/** A single day, as the time for something. */
export const day = (date: ISODate) => ({ from: date, to: date });

/** What is stored of plants that the user means to clear on a day. */
export function toBeCleared(
  day: ISODate,
  crop: Crop,
  actual: Planting['actual'],
): Partial<Planting> {
  const { planting, ctx } = aGrown('2026-12-24', crop, { plan: {}, actual });
  return { ...editWindow(planting, 'clear', { from: day, to: day }, ctx), actual };
}
