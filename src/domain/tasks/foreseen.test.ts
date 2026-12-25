import { describe, expect, it } from 'vitest';
import type { Task } from '../types';
import { asForeseen } from './foreseen';

const picking: Task = {
  key: 'beans:firstHarvest',
  kind: 'harvest',
  title: 'Pick the broad beans',
  window: { from: '2027-06-13', to: '2027-08-02' },
  plantingId: 'beans',
  reasons: [
    { kind: 'text', text: 'When the scar on the bean is still green' },
    { kind: 'season', note: 'First harvest expected 13 Jun to 5 Jul' },
  ],
  action: { stage: 'firstHarvest' },
};
const forecast = {
  firstHarvest: { from: '2027-06-27', to: '2027-07-08' },
  lastHarvest: { from: '2027-07-30', to: '2027-08-08' },
  driftDays: 9,
};

describe('the job for the first picking', () => {
  it('goes by the forecast, and says why it moved', () => {
    expect(asForeseen(picking, new Map([['beans', forecast]]))).toEqual({
      ...picking,
      window: { from: '2027-06-27', to: '2027-08-08' },
      reasons: [
        picking.reasons[0],
        { kind: 'season', note: 'First harvest expected 27 Jun to 8 Jul' },
        { kind: 'drift', days: 9, plantingId: 'beans' },
      ],
    });
  });

  it('says nothing of a few days', () => {
    const { reasons } = asForeseen(picking, new Map([['beans', { ...forecast, driftDays: 4 }]]));
    expect(reasons.map(({ kind }) => kind)).toEqual(['text', 'season']);
  });

  it('is the same for a tree, each season anew', () => {
    const { action: _, plantingId: __, ...job } = picking;
    const apples = { ...job, key: 'tree:harvest:2027-06-20', treeId: 'tree' };
    const known = new Map([['tree', forecast]]);
    expect(asForeseen(apples, known).window.from).toBe('2027-06-27');
    const nextYear = { ...apples, window: { from: '2028-06-20', to: '2028-07-20' } };
    expect(asForeseen(nextYear, known)).toBe(nextYear);
  });

  it('leaves every other job as it is', () => {
    const known = new Map([['beans', forecast]]);
    const last: Task = { ...picking, action: { stage: 'lastHarvest' } };
    const again: Task = { ...picking, key: 'beans:pick:2027-07-01', action: undefined } as Task;
    expect(asForeseen(last, known)).toBe(last);
    expect(asForeseen(again, known)).toBe(again);
    expect(asForeseen(picking, new Map())).toBe(picking);
  });
});
