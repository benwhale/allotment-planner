import { describe, expect, it } from 'vitest';
import { builtInCrops } from '@/data/crops';
import { addDays } from '@/domain/dates';
import { firstStage, resolveMethod, tasksForPlanting } from '@/domain/schedule';
import {
  frost,
  kale,
  leek,
  lettuce,
  rhubarb,
  runnerBean,
  strawberry,
} from '@/domain/schedule/test-crops';
import type { DateWindow, ISODate } from '@/domain/types';
import { grownOf } from './grown';
import { type Picking, pickingOf, pickingOn, pickingShort, pickingWords } from './picking';
import { aGrown, aPlant, known } from './test-grown';

const ripe = (noun: string, from: string, to: string): Picking => ({ noun, season: { from, to } });

describe('when a crop is ready', () => {
  const beans = (date: string) =>
    pickingOf(aGrown(runnerBean, { actual: { sowDirect: '2027-05-20' } }, '2027-06-01'), date);

  it('is from the first day that it may be to the last picking', () => {
    const season = beans('2027-06-01')?.season as DateWindow;
    expect(beans('2027-06-01')?.noun).toBe('runner beans');
    expect(season.from).toBe('2027-08-08'); // 80 days
    expect(season.to > '2027-10-01').toBe(true);
    // It is the same season for as long as it lasts, and then it is over.
    expect(beans(season.to)?.season).toEqual(season);
    expect(beans('2027-12-01')).toBeNull();
  });

  it('ends when the crop is to be cleared, or was', () => {
    const cleared = aGrown(
      runnerBean,
      { actual: { sowDirect: '2027-05-20', clear: '2027-08-20' } },
      '2027-09-01',
    );
    expect(pickingOf(cleared, '2027-08-10')?.season).toEqual({
      from: '2027-08-08',
      to: '2027-08-19',
    });
    expect(pickingOf(cleared, '2027-08-20')).toBeNull();
  });

  it('goes on for leeks and roots until somebody says that the last of them are out', () => {
    const leeks = (today: ISODate, over: { lastHarvest?: ISODate } = {}) =>
      pickingOf(aGrown(leek, { actual: { plantOut: '2027-06-25', ...over } }, today), today);
    // A good while after the last day to lift them.
    expect(leeks('2028-05-20')?.season).toEqual({ from: '2027-09-02', to: '2028-05-20' });
    expect(leeks('2028-01-10', { lastHarvest: '2028-01-10' })).toBeNull();
  });

  it('is over on the day that the last was picked', () => {
    const actual = { sowDirect: '2027-05-20', firstHarvest: '2027-08-10' };
    const beans = (over: { lastHarvest?: ISODate }) =>
      pickingOf(aGrown(runnerBean, { actual: { ...actual, ...over } }, '2027-09-10'), '2027-09-10');
    expect(beans({})).not.toBeNull();
    expect(beans({ lastHarvest: '2027-09-10' })).toBeNull();
    // What stays has a season next year as well.
    const fruit = { plantOut: '2025-09-01', firstHarvest: '2026-06-10', lastHarvest: '2027-06-12' };
    expect(pickingOf(aGrown(strawberry, { actual: fruit }, '2027-06-15'), '2027-06-15')).toEqual(
      ripe('strawberries', '2028-06-05', '2028-07-10'),
    );
  });

  it('comes round every year for what stays', () => {
    const crowns = aGrown(rhubarb, { actual: { plantOut: '2024-11-20' } }, '2026-12-25');
    expect(pickingOf(crowns, '2026-12-25')?.season).toEqual({
      from: '2027-04-01',
      to: '2027-07-15',
    });
    expect(pickingOf(crowns, '2027-05-01')?.season.from).toBe('2027-04-01');
    expect(pickingOf(crowns, '2027-07-16')?.season.from).toBe('2028-04-01');
  });

  it('starts when the forecast says, on whatever day the map shows', () => {
    const grown = aGrown(runnerBean, { actual: { sowDirect: '2027-05-20' } }, '2027-06-01');
    const late = (from: string) => ({
      firstHarvest: { from, to: '2027-09-01' },
      lastHarvest: { from: '2027-11-01', to: '2027-11-20' },
    });
    for (const day of ['2027-04-01', '2027-06-01', '2027-08-30']) {
      expect(pickingOf(grown, day, late('2027-08-20'))?.season).toEqual({
        from: '2027-08-20',
        to: '2027-11-20',
      });
    }
    // It is still being picked after the last day of the plan.
    expect(pickingOf(grown, '2027-11-15', late('2027-08-20'))).not.toBeNull();
  });

  it('keeps the seasons that a forecast is not about', () => {
    const crowns = aGrown(rhubarb, { actual: { plantOut: '2024-11-20' } }, '2026-12-25');
    const forecast = {
      firstHarvest: { from: '2027-04-12', to: '2027-04-20' },
      lastHarvest: { from: '2027-07-10', to: '2027-07-15' },
    };
    expect(pickingOf(crowns, '2027-05-01', forecast)?.season.from).toBe('2027-04-12');
    expect(pickingOf(crowns, '2027-07-16', forecast)?.season.from).toBe('2028-04-01');
  });

  it('never comes for one that failed', () => {
    const grown = aGrown(lettuce, { actual: { sowDirect: '2027-04-20' } });
    const failed = { ...grown, planting: { ...grown.planting, failed: true } };
    expect(pickingOf(grown, '2027-06-01')).not.toBeNull();
    expect(pickingOf(failed, '2027-06-01')).toBeNull();
  });
});

describe('what a bed has to pick', () => {
  const leeks = ripe('leeks', '2027-10-20', '2028-02-10');
  const kales = ripe('kale', '2027-09-01', '2028-04-15');
  const fruit = ripe('strawberries', '2027-06-05', '2027-07-10');

  it('is what comes first, and all that is ready now', () => {
    const all = [leeks, kales, fruit];
    expect(pickingOn(all, '2027-05-20')).toEqual({
      when: 'soon',
      from: '2027-06-05',
      nouns: ['strawberries'],
    });
    expect(pickingOn([leeks, kales], '2027-11-01')).toEqual({
      when: 'now',
      from: '2027-09-01',
      nouns: ['kale', 'leeks'],
    });
    expect(pickingOn(all, '2027-03-01')).toMatchObject({ when: 'later', nouns: ['strawberries'] });
  });

  it('is nothing when all of it is more than a year off', () => {
    expect(pickingOn([], '2027-05-01')).toBeNull();
    expect(pickingOn([ripe('asparagus', '2029-04-20', '2029-06-20')], '2027-05-01')).toBeNull();
  });

  it('is told in a word on a plate, and in a line in the list', () => {
    const told = (date: string, ...all: Picking[]) => {
      const picking = pickingOn(all, date);
      return [picking && pickingShort(picking, date), pickingWords(picking, date)];
    };
    expect(told('2027-11-01', leeks, kales)).toEqual(['Now', 'Kale and leeks now']);
    expect(told('2027-05-14', fruit)).toEqual(['3 wks', 'Strawberries in about 3 weeks']);
    expect(told('2027-06-03', fruit)).toEqual(['1 wk', 'Strawberries in about 1 week']);
    expect(told('2027-01-10', fruit)).toEqual(['Jun', 'Strawberries from early Jun']);
    expect(told('2027-01-10')).toEqual([null, 'Nothing to pick in the year ahead']);
  });
});

it('says that a crop is ready on the same days as Today does, for every crop there is', {
  timeout: 30_000,
}, () => {
  const differ: string[] = [];
  for (const crop of builtInCrops) {
    if (crop.glyph === 'tree') continue;
    for (const method of crop.methods) {
      const plan = resolveMethod({ crop, method }, frost, 2027);
      const stage = firstStage(method);
      const start = plan[stage]?.from as ISODate;
      // Nothing is written down but the start.
      const row = aPlant(crop, { methodId: method.id, plan, actual: { [stage]: start } });
      for (let days = 10; days < 610; days += 30) {
        const today = addDays(start, days);
        const catalogue = { crop: () => crop, variety: () => undefined };
        const [grown] = grownOf([row], known({ catalogue, today }));
        const picking = grown && pickingOf(grown, today);
        const jobs = tasksForPlanting(row, { crop, frost, today, bed: { cover: 'open' } });
        const isDue = jobs.some(
          ({ kind, window, action }) =>
            kind === 'harvest' &&
            window.from <= today &&
            // The last of it is asked for until it is done. See `agenda`.
            (window.to >= today || (action && 'stage' in action && action.stage === 'lastHarvest')),
        );
        const isRipe = Boolean(picking && picking.season.from <= today);
        if (isRipe !== isDue) differ.push(`${crop.id}, ${method.id}, ${today}`);
      }
    }
  }
  expect(differ).toEqual([]);
});

it('takes a crop by the name it has in a sentence', () => {
  const at = '2027-01-10';
  const nouns = [leek, kale, strawberry].map((crop) => pickingOf(aGrown(crop), at)?.noun);
  expect(nouns).toEqual(['leeks', 'kale', 'strawberries']);
});
