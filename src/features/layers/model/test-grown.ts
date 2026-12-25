/** Plantings of the schedule engine's made-up crops, as the tests of the layers need them. */
import { allCrops, aPlanting, frost } from '@/domain/schedule/test-crops';
import type { Crop, New, Planting } from '@/domain/types';
import { type Grown, grownOf, type Known } from './grown';

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };

/** Planned from the crop's calendar for 2027, unless told otherwise. */
export const aPlant = (
  crop: Crop,
  over: Partial<New<Planting>> & { id?: string } = {},
): Planting => ({ ...meta, ...aPlanting(crop, over) });

export const known = (over: Partial<Known> = {}): Known => ({
  catalogue: { crop: (id) => allCrops.find((c) => c.id === id), variety: () => undefined },
  beds: [{ id: 'bed', cover: 'open' }],
  harvests: [],
  frost,
  today: '2027-01-10',
  ...over,
});

export const aGrown = (
  crop: Crop,
  over: Partial<New<Planting>> & { id?: string } = {},
  today = '2027-01-10',
): Grown => {
  const [grown] = grownOf([aPlant(crop, over)], known({ today }));
  if (!grown) throw new Error(`No ${crop.name} on ${today}`);
  return grown;
};
