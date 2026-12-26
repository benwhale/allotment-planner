import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { plotForecasts } from '@/domain/forecast';
import { bestWays, firstStage, nextStart } from '@/domain/schedule';
import type { GrowItem, ISODate, Planting, Tree } from '@/domain/types';
import { aTree, frost, list, planned, plot } from '@/test/drafting';
import { busyMonths, type CalendarInput, choicesIn, jobsIn, monthAhead, readyIn } from './model';

const WINTER = '2026-12-26';

function inputOn(
  today: ISODate,
  plantings: Planting[] = [],
  { items = [], trees = [] }: { items?: GrowItem[]; trees?: Tree[] } = {},
): CalendarInput {
  const { beds } = plot();
  const forecasts = plotForecasts(
    { beds, plantings, trees, harvests: [], observations: [], problemLogs: [] },
    { library: builtInCatalogue, frost, today },
  );
  const { crops, crop: cropOf, variety: varietyOf } = builtInCatalogue;
  return { forecasts, beds, trees, crops, cropOf, varietyOf, items, packets: [], frost, today };
}
const MARCH = monthAhead(3, WINTER);

describe('a month', () => {
  it('is the next one with that number, or this one', () => {
    expect(MARCH).toEqual({ from: '2027-03-01', to: '2027-03-31' });
    expect(monthAhead(12, WINTER)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthAhead(2, '2028-01-05').to).toBe('2028-02-29');
  });
});

describe('the jobs of the plan', () => {
  const leeks = planned('leek', 'Bed 1', '2027-03-10');

  it('are in the months in which they are due, with their bed', () => {
    const input = inputOn(WINTER, [leeks]);
    expect(jobsIn(input, MARCH)).toMatchObject([
      { title: 'Leek', aside: 'Bed 1', words: expect.stringMatching(/^Sow .* Mar.*\.$/) },
    ]);
    expect(jobsIn(input, monthAhead(1, WINTER))).toEqual([]);
    expect(busyMonths(input)).toContain(3);
    const [out] = [leeks.plan.plantOut];
    const month = Number(out?.from.slice(5, 7));
    expect(jobsIn(input, monthAhead(month, WINTER)).at(-1)?.words).toMatch(/^Plant out /);
  });

  it('go once they are done, and stay in this month while they are late', () => {
    const { from = '', to = '' } = leeks.plan.sowDirect ?? leeks.plan.sowIndoors ?? {};
    const stage = leeks.plan.sowDirect ? 'sowDirect' : 'sowIndoors';
    const late = `${to.slice(0, 5)}04-28`;
    const april = monthAhead(4, late);
    expect(jobsIn(inputOn(late, [leeks]), april)[0]?.words).toMatch(/ soon\. It was planned for /);
    const done = { ...leeks, actual: { [stage]: from } };
    const words = jobsIn(inputOn(late, [done]), april).map((job) => job.words);
    expect(words.filter((w) => w.startsWith('Sow'))).toEqual([]);
  });
});

describe('what is ready', () => {
  it('has crops and trees, in the months of their harvest only', () => {
    const beans = planned('broad-bean', 'Bed 1', '2027-03-10');
    const input = inputOn(WINTER, [beans], { trees: [aTree(1000, 1000)] });
    const at = (month: number) => readyIn(input, monthAhead(month, WINTER)).map((r) => r.crop.id);
    expect(at(3)).toEqual([]);
    expect(at(7)).toEqual(['broad-bean']);
    expect(at(9)).toEqual(['apple']);
    const [row] = readyIn(input, monthAhead(7, WINTER));
    expect(row?.words).toMatch(/^Planned to be ready /);
  });
});

describe('what could be started', () => {
  it('is all that the schedule has open then, and nothing else', () => {
    for (const today of ['2027-01-10', '2027-04-12', '2027-07-20', '2027-10-05']) {
      const input = inputOn(today);
      const month = monthAhead(Number(today.slice(5, 7)), today);
      const open = builtInCatalogue.crops.flatMap((crop) =>
        bestWays({ crop, variety: undefined })
          .filter((method) => nextStart({ crop, variety: undefined, method }, frost, today).isOpen)
          .map((method) => `${crop.id} ${firstStage(method)}`),
      );
      const keys = choicesIn(input, month).map(({ key }) => key);
      for (const one of open) expect(keys, `${today} ${one}`).toContain(one);
      for (const { key, id } of choicesIn(input, month)) {
        const crop = builtInCatalogue.crop(id);
        const opens = crop?.methods
          .filter((method) => key === `${id} ${firstStage(method)}`)
          .map((method) => nextStart({ crop, variety: undefined, method }, frost, today).window);
        expect(
          opens?.some(({ from }) => from <= month.to),
          `${today} ${key}`,
        ).toBe(true);
      }
    }
  });

  it('says whose it is, the plan first', () => {
    const items = list('carrot', 'leek');
    const input = inputOn(WINTER, [planned('leek', 'Bed 1', '2027-03-10')], { items });
    const mine = Object.fromEntries(choicesIn(input, MARCH).map(({ id, mine }) => [id, mine]));
    expect(mine).toMatchObject({ leek: 'plan', carrot: 'list', parsnip: null });
  });

  it('is not what stands for years already, unless it is wanted', () => {
    const rhubarb = planned('rhubarb', 'Bed 1', '2020-03-01', {
      plan: {},
      actual: { plantOut: '2020-03-01' },
    });
    const mineOf = (items: GrowItem[]) =>
      choicesIn(inputOn(WINTER, [rhubarb], { items }), MARCH).filter(({ id }) => id === 'rhubarb');
    expect(mineOf([])).toMatchObject([{ mine: null }]);
    expect(mineOf(list('rhubarb'))).toMatchObject([{ mine: 'list' }]);
  });

  it('says so when the best time has gone', () => {
    const april = '2027-04-29';
    const words = choicesIn(inputOn(april), monthAhead(4, april)).map((one) => one.words);
    expect(words.some((w) => /^Late, but worth doing until /.test(w))).toBe(true);
    expect(words.every((w) => /^(Late, but worth doing until|Best) .*\.$/.test(w))).toBe(true);
  });
});
