import { describe, expect, it } from 'vitest';
import type { Crop, Planting } from '../types';
import { phasesOf } from './phases';
import { expectationOf } from './reflow';
import { aCrop, aPlanting, frost, garlic, leek, lettuce, rhubarb } from './test-crops';

const in2027 = { from: '2027-01-01', to: '2027-12-31' };

const contextOf = (crop: Crop, today: string) => ({ crop, frost, today });

const phases = (
  crop: Crop,
  over: Partial<Planting> = {},
  { today = '2027-01-05', during = in2027 } = {},
) => phasesOf(aPlanting(crop, over), contextOf(crop, today), during);

describe('the phases of a planting', () => {
  it('are what happened, once it is logged', () => {
    const actual = {
      sowIndoors: '2027-03-01',
      plantOut: '2027-06-10',
      firstHarvest: '2027-11-01',
      lastHarvest: '2028-01-10',
      clear: '2028-01-20',
    };
    expect(phases(leek, { actual }, { today: '2028-02-20' })).toEqual({
      raised: { from: '2027-03-01', to: '2027-06-10' },
      inBed: { from: '2027-06-10', to: '2028-01-20' },
      picked: [{ from: '2027-11-01', to: '2028-01-10' }],
    });
  });

  it('are what is expected until then', () => {
    const { get } = expectationOf(aPlanting(leek), contextOf(leek, '2027-01-05'));
    const { raised, inBed, picked } = phases(leek);
    expect(raised).toEqual({
      from: get('sowIndoors')?.expected.from,
      to: get('plantOut')?.expected.from,
    });
    expect(inBed?.from).toBe(raised?.to);
    expect(picked).toEqual([{ from: get('firstHarvest')?.expected.from, to: inBed?.to }]);
  });

  it('follow what was logged late', () => {
    const late = phases(
      leek,
      { actual: { sowIndoors: '2027-03-01', plantOut: '2027-07-20' } },
      { today: '2027-07-21' },
    );
    const onTime = phases(
      leek,
      { actual: { sowIndoors: '2027-03-01', plantOut: '2027-06-10' } },
      { today: '2027-07-21' },
    );
    expect(late.inBed?.from).toBe('2027-07-20');
    expect((late.picked[0]?.from ?? '') > (onTime.picked[0]?.from ?? '')).toBe(true);
  });

  it('leave out the pots of a crop that is sown where it grows', () => {
    const { raised, inBed } = phases(lettuce, { methodId: 'direct-sow' });
    expect(raised).toBeNull();
    expect(inBed?.from).toBe('2027-03-27');
  });

  it('are given in full, also outside the years that are asked for', () => {
    const { inBed, picked } = phases(garlic);
    expect(inBed?.from).toMatch(/^2027-10/);
    expect(inBed?.to).toMatch(/^2028-07/);
    expect(picked).toHaveLength(1);
  });
});

describe('a planting that came to nothing', () => {
  it('never got to its bed when it failed in its pots', () => {
    const failed = { failed: true, actual: { sowIndoors: '2027-03-01' } };
    expect(phases(leek, failed, { today: '2027-06-20' })).toEqual({
      raised: null,
      inBed: null,
      picked: [],
    });
  });

  it('is in its bed until it was cleared, or until today, with nothing to pick', () => {
    const actual = { sowIndoors: '2027-03-01', plantOut: '2027-06-10' };
    const look = { today: '2027-09-20' };
    const { raised, ...failed } = phases(leek, { failed: true, actual }, look);
    expect(raised).toEqual({ from: '2027-03-01', to: '2027-06-10' });
    expect(failed).toEqual({ inBed: { from: '2027-06-10', to: '2027-09-20' }, picked: [] });
    const cleared = { failed: true, actual: { ...actual, clear: '2027-08-20' } };
    expect(phases(leek, cleared, look).inBed?.to).toBe('2027-08-20');
  });

  it('keeps what was picked before it failed', () => {
    const actual = { plantOut: '2027-06-10', firstHarvest: '2027-11-01', clear: '2027-12-01' };
    expect(phases(leek, { failed: true, actual }, { today: '2027-12-20' }).picked).toEqual([
      { from: '2027-11-01', to: '2027-12-01' },
    ]);
  });

  it('is nowhere when nobody sowed it in time', () => {
    const missed = phases(lettuce, { methodId: 'direct-sow' }, { today: '2029-01-05' });
    expect(missed).toEqual({ raised: null, inBed: null, picked: [] });
  });
});

describe('the phases of a perennial', () => {
  const standing = { plan: {} };

  it('have a season to pick in every year that is asked for', () => {
    const during = { from: '2026-01-01', to: '2027-12-31' };
    expect(phases(rhubarb, standing, { during })).toEqual({
      raised: null,
      inBed: { from: null, to: null },
      picked: [
        { from: '2026-04-01', to: '2026-07-15' },
        { from: '2027-04-01', to: '2027-07-15' },
      ],
    });
  });

  it('have none before the plants are old enough, nor after they are gone', () => {
    const planted = { plan: {}, actual: { plantOut: '2027-03-10' } };
    const next = { from: '2028-01-01', to: '2028-12-31' };
    expect(phases(rhubarb, planted).picked).toEqual([]);
    expect(phases(rhubarb, planted, { during: next }).picked).toHaveLength(1);
    const cleared = { plan: {}, actual: { clear: '2027-05-10' } };
    expect(phases(rhubarb, cleared, { today: '2027-06-01' })).toMatchObject({
      inBed: { from: null, to: '2027-05-10' },
      picked: [{ from: '2027-04-01', to: '2027-05-10' }],
    });
  });

  it('can have a season that runs over the new year', () => {
    const { perennial } = rhubarb;
    const winter = aCrop({
      ...rhubarb,
      id: 'winter',
      ...(perennial && { perennial: { ...perennial, harvestWindows: [['11-01', '02-15']] } }),
    });
    expect(phases(winter, standing).picked).toEqual([
      { from: '2026-11-01', to: '2027-02-15' },
      { from: '2027-11-01', to: '2028-02-15' },
    ]);
  });
});
