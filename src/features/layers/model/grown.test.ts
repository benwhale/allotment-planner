import { expect, it } from 'vitest';
import { lettuce, runnerBean } from '@/domain/schedule/test-crops';
import type { Bed, Harvest } from '@/domain/types';
import { grownOf } from './grown';
import { aPlant, known } from './test-grown';

const lettuces = aPlant(lettuce, { actual: { sowDirect: '2027-04-20' } });
const picked: Harvest = {
  id: 'picked',
  plantingId: lettuces.id,
  date: '2027-07-20',
  quantity: { kind: 'count', n: 2 },
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 1,
};

it('joins a planting with its harvests, and with the frost under the cover of its bed', () => {
  const under = (cover: Bed['cover']) =>
    grownOf([lettuces], known({ harvests: [picked], beds: [{ id: 'bed', cover }] }))[0];
  expect(under('open')?.planting.actual.firstHarvest).toBe('2027-07-20');
  const lastFrost = (cover: Bed['cover']) => under(cover)?.ctx.frost?.lastGrassSafe ?? '';
  expect(lastFrost('open')).toBe('2027-05-15');
  expect(lastFrost('polytunnel') < '2027-05-15').toBe(true);
});

it('leaves out a crop that the library has lost, and a plan that nobody carried out in time', () => {
  const rows = [
    aPlant(runnerBean, { id: 'beans' }),
    aPlant({ ...lettuce, id: 'gone' }, { id: 'unknown' }),
  ];
  const on = (today: string) => grownOf(rows, known({ today })).map(({ planting }) => planting.id);
  expect(on('2027-05-20')).toEqual(['beans']);
  expect(on('2027-12-20')).toEqual([]);
});
