import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { plotForecasts } from '@/domain/forecast';
import { bestWays, firstStage, nextStart, otherWays } from '@/domain/schedule';
import type { GrowItem, ISODate, Planting, SeedPacket, Tree } from '@/domain/types';
import { aTree, frost, list, planned, plot } from '@/test/drafting';
import {
  allIn,
  busyMonths,
  type CalendarInput,
  jobsIn,
  monthAhead,
  readyIn,
  yoursIn,
} from './model';

const WINTER = '2026-12-26';

function inputOn(
  today: ISODate,
  plantings: Planting[] = [],
  {
    items = [],
    trees = [],
    packets = [],
  }: Partial<Pick<CalendarInput, 'items' | 'packets'>> & { trees?: Tree[] } = {},
): CalendarInput {
  const { beds } = plot();
  const forecasts = plotForecasts(
    { beds, plantings, trees, harvests: [], observations: [], problemLogs: [] },
    { library: builtInCatalogue, frost, today },
  );
  const { crops, crop: cropOf, variety: varietyOf } = builtInCatalogue;
  return { forecasts, beds, trees, crops, cropOf, varietyOf, items, packets, frost, today };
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
  const NOVEMBER = '2026-11-02';
  const packet = (varietyId: string, over: Partial<SeedPacket> = {}): SeedPacket => ({
    ...{ id: varietyId, plotId: 'plot', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 },
    ...{ cropId: 'broad-bean', varietyId, varietyName: varietyId, packedYear: 2026 },
    ...over,
  });
  const nowOn = (today: ISODate) => monthAhead(Number(today.slice(5, 7)), today);
  const yours = (input: CalendarInput, month = nowOn(input.today)) =>
    yoursIn(input, month).map(({ id, start, mine }) => `${id} ${start} ${mine}`);

  it('is all that the schedule has open then, and nothing else', () => {
    for (const today of ['2027-01-10', '2027-04-12', '2027-07-20', '2027-10-05', NOVEMBER]) {
      const input = inputOn(today);
      const month = nowOn(today);
      const starts = builtInCatalogue.crops.flatMap((crop) =>
        [...bestWays({ crop, variety: undefined }), ...otherWays({ crop, variety: undefined })].map(
          (method) => ({
            key: `${crop.id} ${firstStage(method)}`,
            next: nextStart({ crop, variety: undefined, method }, frost, today),
          }),
        ),
      );
      const found = new Set(allIn(input, month).map(({ id, start }) => `${id} ${start}`));
      for (const { key, next } of starts) {
        if (next.isOpen) expect(found, `${today} ${key}`).toContain(key);
      }
      for (const key of found) {
        const opens = starts.filter((one) => one.key === key).map(({ next }) => next.window.from);
        expect(
          opens.some((from) => from <= month.to),
          `${today} ${key}`,
        ).toBe(true);
      }
    }
  });

  it('says it when only some varieties are for that time', () => {
    const beans = allIn(inputOn(NOVEMBER), nowOn(NOVEMBER)).find(({ id }) => id === 'broad-bean');
    expect(beans?.words).toMatch(/^Some varieties: best /);
  });

  it('goes by what each packet in the box can do', () => {
    const packets = [packet('aquadulce-claudia'), packet('witkiem-manita')];
    const input = inputOn(NOVEMBER, [], { packets });
    expect(yoursIn(input, nowOn(NOVEMBER)).map(({ title }) => title)).toEqual([
      'Broad bean ‘Aquadulce Claudia’',
    ]);
    const spring = yoursIn(input, monthAhead(3, NOVEMBER)).map(({ title }) => title);
    expect(spring).toContain('Broad bean ‘Witkiem Manita’');
  });

  it('is not hidden by a packet that is empty, nor made of sets that are too old', () => {
    const empty = inputOn(WINTER, [], {
      packets: [packet('aquadulce-claudia', { amount: 'empty' })],
    });
    expect(yours(empty, MARCH)).toEqual([]);
    expect(allIn(empty, MARCH).map(({ id }) => id)).toContain('broad-bean');
    const sets = (packedYear: number) => {
      const { varietyId: _, ...onions } = packet('onions', { cropId: 'onion', unit: 'sets' });
      return yours(inputOn(WINTER, [], { packets: [{ ...onions, packedYear }] }), MARCH);
    };
    expect(sets(2023)).toEqual([]);
    expect(sets(2027)).toEqual(['onion plantOut box']);
  });

  it('has what is on the grow list in the month and the way that it is wanted', () => {
    const items = list(['carrot', { start: { from: '2027-06-01', to: '2027-06-30' } }]);
    const input = inputOn(WINTER, [], { items });
    expect(yours(input, MARCH)).toEqual([]);
    expect(yoursIn(input, monthAhead(6, WINTER))).toMatchObject([
      { id: 'carrot', mine: 'list', words: 'Sow outdoors in June.' },
    ]);
    // Without a time it is there for as long as it can be sown.
    const whenever = inputOn(WINTER, [], { items: list('carrot') });
    for (const month of [3, 4, 5, 6]) {
      expect(yours(whenever, monthAhead(month, WINTER))).toContain('carrot sowDirect list');
    }
    const missed = list(['carrot', { seasonYear: 2026 }]);
    expect(yours(inputOn(WINTER, [], { items: missed }), monthAhead(5, WINTER))).toEqual([]);
    // Also in September, when the next season has begun for the rest of the plan.
    const [radish] = list('radish');
    if (!radish) throw new Error('It should be there');
    const late = inputOn('2027-09-02', [], { items: [radish] });
    expect(yours(late)).toEqual(['radish sowDirect list']);
  });

  it('has a crop again after it was grown, but not after it was missed or failed', () => {
    const leeks = planned('leek', 'Bed 1', '2026-03-10');
    const actual = { sowDirect: '2026-03-12', clear: '2026-11-30' };
    const inMarch = (over: Partial<Planting>) => {
      const rows = yoursIn(inputOn(WINTER, [{ ...leeks, ...over }]), MARCH);
      return [...new Set(rows.map(({ mine }) => mine))];
    };
    expect(inMarch({ actual })).toEqual(['grown']);
    expect(inMarch({})).toEqual([]);
    const { plan } = planned('leek', 'Bed 1', '2027-04-10');
    expect(inMarch({ plan, seasonYear: 2027 })).toEqual(['plan']);
    expect(inMarch({ actual, failed: true })).toEqual([]);
    const forgotten = { ...planned('leek', 'Bed 1', '2025-03-10'), id: 'forgotten' };
    expect(yours(inputOn(WINTER, [forgotten]), MARCH)).toEqual([]);
    const both = inputOn(WINTER, [{ ...leeks, actual }, forgotten]);
    expect(yoursIn(both, MARCH).map(({ mine }) => mine)).toContain('grown');
    expect(yoursIn(both, MARCH).map(({ mine }) => mine)).not.toContain('plan');
  });

  it('goes by the variety that was grown, and keeps other varieties of what is listed', () => {
    const beans = planned('broad-bean', 'Bed 1', '2025-11-05', {
      varietyId: 'aquadulce-claudia',
      actual: { sowDirect: '2025-11-05', clear: '2026-07-10' },
    });
    expect(yours(inputOn(NOVEMBER, [beans]))).toEqual(['broad-bean sowDirect grown']);
    const items = list(['broad-bean', { varietyId: 'witkiem-manita' }]);
    const input = inputOn(WINTER, [], { items, packets: [packet('imperial-green-longpod')] });
    const mine = yoursIn(input, MARCH).map((row) => row.mine);
    expect(mine).toContain('list');
    expect(mine).toContain('box');
  });

  it('is beside what the plan starts then, and not hidden by what it plants out', () => {
    const lettuce = planned('lettuce-loose-leaf', 'Bed 1', '2027-03-01', {
      methodId: 'indoor-sow',
      plan: {
        sowIndoors: { from: '2027-03-01', to: '2027-03-15' },
        plantOut: { from: '2027-04-05', to: '2027-04-20' },
      },
    });
    const input = inputOn(WINTER, [lettuce]);
    expect(jobsIn(input, MARCH).map(({ stage }) => stage)).toContain('sowIndoors');
    expect(yours(input, MARCH)).not.toContain('lettuce-loose-leaf sowIndoors plan');
    const april = monthAhead(4, WINTER);
    expect(jobsIn(input, april).map(({ stage }) => stage)).toEqual(['plantOut']);
    expect(yours(input, april)).toContain('lettuce-loose-leaf sowDirect plan');
  });

  it('is not what stands for years already, unless it is wanted', () => {
    const rhubarb = planned('rhubarb', 'Bed 1', '2020-03-01', {
      plan: {},
      actual: { plantOut: '2020-03-01' },
    });
    const mineOf = (items: GrowItem[]) => {
      const input = inputOn(WINTER, [rhubarb], { items });
      return Array.from({ length: 12 }, (_, i) => yours(input, monthAhead(i + 1, WINTER))).flat();
    };
    expect(mineOf([])).toEqual([]);
    expect(mineOf(list('rhubarb')).join()).toContain('rhubarb plantOut list');
  });

  it('says so when the best time has gone', () => {
    const april = '2027-04-29';
    const words = allIn(inputOn(april), nowOn(april)).map((one) => one.words);
    expect(words.some((w) => /^Late, but worth doing until /.test(w))).toBe(true);
    const some = /^(Some varieties: l|L)ate, but worth doing until |^(Some varieties: b|B)est /;
    expect(words.filter((w) => !some.test(w))).toEqual([]);
  });
});
