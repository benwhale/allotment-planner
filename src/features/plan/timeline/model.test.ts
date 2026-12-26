import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { forecastInShort, plotForecasts } from '@/domain/forecast';
import type { Harvest, ISODate, Observation, Planting, Tree } from '@/domain/types';
import { aTree, crop, frost, grew, planned, plot } from '@/test/drafting';
import { byCrop, type TimelineInput, timelineOf, yearsOf } from './model';
import { emptyWords, spokenWords } from './words';

const WINTER = '2026-12-26';

interface Known {
  trees?: Tree[];
  harvests?: Harvest[];
  observations?: Observation[];
  over?: Partial<ReturnType<typeof plot>>;
}

function inputOn(today: ISODate, plantings: Planting[], known: Known = {}): TimelineInput {
  const { trees = [], harvests = [], observations = [], over = {} } = known;
  const { beds } = plot(over);
  const forecasts = plotForecasts(
    { beds, plantings, trees, harvests, observations, problemLogs: [] },
    { library: builtInCatalogue, frost, today },
  );
  return { forecasts, beds, trees, cropOf: builtInCatalogue.crop, today };
}

const rowsIn = (input: TimelineInput, year = 2027) =>
  timelineOf(input, year).groups.flatMap(({ rows }) => rows);
const looks = (input: TimelineInput, year = 2027) =>
  rowsIn(input, year)[0]?.spans.map(
    ({ look, isPlanned }) => `${isPlanned ? 'planned ' : ''}${look}`,
  );

describe('the bars of a planting', () => {
  const leeks = planned('leek', 'Bed 1', '2027-03-15');

  it('are all plans until it has been started', () => {
    expect(looks(inputOn(WINTER, [leeks]))).toEqual([
      'planned raised',
      'planned ground',
      'planned harvest',
    ]);
  });

  it('are what is happening from then on, with the harvest beside the one that was planned', () => {
    const actual = { sowIndoors: '2027-04-20', plantOut: '2027-07-10' };
    const input = inputOn('2027-07-20', [{ ...leeks, actual }]);
    expect(looks(input)).toEqual(['raised', 'ground', 'planned harvest', 'harvest']);
    const spans = rowsIn(input)[0]?.spans ?? [];
    const forecast = input.forecasts.of.get(leeks.id);
    expect(spans[2]?.from).toBe(leeks.plan.firstHarvest?.from);
    expect(spans[3]).toMatchObject({
      from: forecast?.firstHarvest.from,
      to: forecast?.lastHarvest.to,
    });
  });

  it('never have it leave its bed before the last of it is picked', () => {
    for (const today of ['2027-07-20', '2027-10-01', '2027-12-20']) {
      const actual = { sowIndoors: '2027-04-20', plantOut: '2027-07-10' };
      const spans = rowsIn(inputOn(today, [{ ...leeks, actual }]))[0]?.spans ?? [];
      const end = (look: string) =>
        spans.filter((s) => s.look === look && !s.isPlanned).map(({ to }) => to ?? '9999')[0] ?? '';
      expect(end('ground') >= end('harvest'), today).toBe(true);
    }
  });

  it('are in both years for what stands over the winter', () => {
    const garlic = planned('garlic', 'Bed 1', '2026-10-20', {
      seasonYear: 2027,
      actual: { sowDirect: '2026-10-20', plantOut: '2026-10-20' },
    });
    const input = inputOn(WINTER, [garlic]);
    expect(looks(input, 2026)).toEqual(['ground']);
    expect(looks(input, 2027)).toContain('harvest');
    expect(rowsIn(input, 2028)).toEqual([]);
  });

  it('are none for what is only known to have grown in a year', () => {
    const [row] = rowsIn(inputOn(WINTER, [grew('carrot', 'Bed 1', 2025)]), 2025);
    expect(row).toMatchObject({ words: 'Grew here in 2025.', spans: [] });
  });
});

describe('a harvest', () => {
  const picking = (id: string, date: ISODate, over: Partial<Harvest>): Harvest => ({
    ...{ id, plotId: 'plot', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 },
    ...{ date, quantity: { kind: 'g', g: 500 } },
    ...over,
  });
  const solid = (input: TimelineInput, year: number) =>
    rowsIn(input, year)[0]?.spans.filter((s) => s.look === 'harvest' && !s.isPlanned) ?? [];

  it('of one day still shows', () => {
    const day = '2027-07-10';
    const garlic = planned('garlic', 'Bed 1', '2027-02-10', {
      actual: {
        plantOut: '2027-02-10',
        sowDirect: '2027-02-10',
        firstHarvest: day,
        lastHarvest: day,
      },
    });
    expect(solid(inputOn('2027-08-01', [garlic]), 2027)).toMatchObject([{ from: day, to: day }]);
  });

  it('of what stays is that of its own season', () => {
    const rhubarb = planned('rhubarb', 'Bed 1', '2020-03-01', {
      plan: {},
      actual: { plantOut: '2020-03-01' },
    });
    const harvests = [
      picking('a', '2026-05-01', { plantingId: rhubarb.id }),
      picking('b', '2027-04-20', { plantingId: rhubarb.id }),
    ];
    const input = inputOn('2027-05-20', [rhubarb], { harvests });
    expect(solid(input, 2027).map(({ from }) => from)).toEqual(['2027-04-20']);
    const [before] = solid(input, 2026);
    expect(before?.to?.slice(0, 4)).toBe('2026');
  });

  it('of what stays ends with the last picking of that season', () => {
    const rhubarb = planned('rhubarb', 'Bed 1', '2020-03-01', {
      plan: {},
      actual: { plantOut: '2020-03-01' },
    });
    const harvests = [picking('a', '2027-05-20', { plantingId: rhubarb.id, final: true })];
    const input = inputOn('2027-06-20', [rhubarb], { harvests });
    expect(solid(input, 2027).map(({ to }) => to)).toEqual(['2027-05-20']);
    expect(solid(input, 2028)).toHaveLength(1);
  });

  it('that runs over new year is there at both ends of a year', () => {
    const artichokes = planned('jerusalem-artichoke', 'Bed 1', '2024-03-01', {
      plan: {},
      actual: { plantOut: '2024-03-01' },
    });
    const harvests = [picking('a', '2027-01-10', { plantingId: artichokes.id })];
    const months = solid(inputOn('2027-01-20', [artichokes], { harvests }), 2027).map(
      ({ from, to }) => [from?.slice(0, 7), to?.slice(0, 7)],
    );
    expect(months).toContainEqual(['2027-01', '2027-03']);
    expect(months).toContainEqual(['2027-11', '2028-03']);
  });

  it('is one, and where the forecast has it, after somebody has said not yet', () => {
    const beetroot = planned('beetroot', 'Bed 1', '2027-04-15', {
      actual: { sowDirect: '2027-04-15' },
    });
    const observation = {
      ...picking('o', '2027-08-20', { plantingId: beetroot.id }),
      readiness: 'not-yet',
    } as unknown as Observation;
    const input = inputOn('2027-08-21', [beetroot], { observations: [observation] });
    const forecast = input.forecasts.of.get(beetroot.id);
    expect(solid(input, 2027)).toMatchObject([{ from: forecast?.firstHarvest.from }]);
  });

  it('comes again in spring for chard that was left standing', () => {
    const chard = planned('chard', 'Bed 1', '2026-04-20', {
      actual: { sowDirect: '2026-04-20', firstHarvest: '2026-08-01' },
    });
    const input = inputOn('2027-02-01', [chard]);
    expect(rowsIn(input)[0]?.words).toContain('again');
    const spring = { from: '2027-03-15', to: '2027-05-31' };
    expect(solid(input, 2027).at(-1)).toMatchObject(spring);
    // Also once the first of those cuts is logged.
    const harvests = [picking('a', '2027-04-01', { plantingId: chard.id })];
    expect(solid(inputOn('2027-04-20', [chard], { harvests }), 2027).at(-1)).toMatchObject(spring);
  });

  it('that never came is not drawn, and keeps no bed taken in the year after', () => {
    const leeks = planned('leek', 'Bed 1', '2027-03-15');
    const inPots = { ...leeks, failed: true, actual: { sowIndoors: '2027-03-15' } };
    const actual = { sowIndoors: '2027-03-15', plantOut: '2027-06-10', clear: '2027-09-01' };
    for (const gone of [inPots, { ...leeks, actual }, { ...leeks, failed: true, actual }]) {
      const input = inputOn('2027-10-01', [gone]);
      expect(rowsIn(input, 2027)).toHaveLength(1);
      expect(looks(input, 2027)).not.toContain('planned harvest');
      expect(timelineOf(input, 2028).empty.map(({ name }) => name)).toContain('Bed 1');
    }
  });

  it('of a tree is over once its last picking is logged', () => {
    const tree = { ...aTree(100, 60), plantedYear: 2010 };
    const harvests = [picking('a', '2026-09-15', { treeId: tree.id, final: true })];
    const input = inputOn('2026-09-20', [], { trees: [tree], harvests });
    const over = { words: 'Its season of 2026 is over.', spans: [] };
    expect(rowsIn(input, 2026)[0]).toMatchObject(over);
    expect(rowsIn(inputOn(WINTER, [], { trees: [tree] }), 2026)[0]).toMatchObject(over);
    expect(rowsIn(input, 2028)[0]?.words).toMatch(/^Usually ready mid Aug to /);
  });
});

describe('the words of a row', () => {
  it('are the forecast that every other screen has', () => {
    const beans = planned('broad-bean', 'Bed 1', '2027-03-10', {
      actual: { sowDirect: '2027-03-10' },
    });
    const input = inputOn('2027-04-20', [beans]);
    const forecast = input.forecasts.of.get(beans.id);
    if (!forecast) throw new Error('It should have one');
    expect(rowsIn(input)[0]?.words).toContain(
      forecastInShort(forecast, crop('broad-bean'), '2027-04-20'),
    );
  });
});

describe('the bars', () => {
  it('are told to a screen reader, as far as they are in the year', () => {
    const spans = [
      { look: 'ground', from: '2026-10-20', to: '2027-07-20' },
      { look: 'harvest', isPlanned: true, from: '2027-07-01', to: '2027-07-20' },
    ] as const;
    expect(spokenWords({ spans: [...spans] }, 2027)).toBe(
      'In the ground early Jan to mid Jul. Planned: Harvest early Jul to mid Jul.',
    );
  });
});

describe('a tree', () => {
  const inBed = aTree(100, 60);

  it('is in the bed that it stands in, which is then not empty', () => {
    const { groups, empty } = timelineOf(inputOn(WINTER, [], { trees: [inBed] }), 2027);
    expect(groups.map(({ bed }) => bed?.name)).toEqual(['Bed 1']);
    expect(groups[0]?.rows[0]).toMatchObject({ kind: 'tree', title: 'Apple tree' });
    expect(groups[0]?.rows[0]?.words).not.toBe('');
    expect(empty.map(({ name }) => name)).toEqual(['Bed 2']);
  });

  it('stands apart when it is in no bed, and says nothing of the past', () => {
    const input = inputOn(WINTER, [], { trees: [aTree(1000, 1000)] });
    expect(timelineOf(input, 2027).groups).toMatchObject([{ bed: null }]);
    expect(timelineOf(input, 2025).groups).toEqual([]);
  });

  it('is not picked before it is old enough', () => {
    const young = { ...inBed, plantedYear: 2026 };
    const [row] = rowsIn(inputOn(WINTER, [], { trees: [young] }));
    expect(row).toMatchObject({ words: 'Too young to pick in 2027.', spans: [] });
  });
});

describe('the whole of a year', () => {
  it('has beds in their order, and in each what comes first', () => {
    const input = inputOn(WINTER, [
      planned('leek', 'Bed 2', '2027-03-15'),
      planned('kale', 'Bed 1', '2027-05-10'),
      planned('broad-bean', 'Bed 1', '2027-03-01'),
    ]);
    const { groups, empty } = timelineOf(input, 2027);
    expect(groups.map(({ bed, rows }) => [bed?.name, ...rows.map((r) => r.crop.id)])).toEqual([
      ['Bed 1', 'broad-bean', 'kale'],
      ['Bed 2', 'leek'],
    ]);
    expect(empty).toEqual([]);
    expect(byCrop(timelineOf(input, 2027)).map((r) => [r.crop.id, r.bed?.name])).toEqual([
      ['broad-bean', 'Bed 1'],
      ['kale', 'Bed 1'],
      ['leek', 'Bed 2'],
    ]);
  });

  it('does not ask for crops where none are to go', () => {
    const [one, two] = plot().beds;
    if (!one || !two) throw new Error('There are two');
    const over = { beds: [one, { ...two, use: 'fallow' as const }] };
    const { empty } = timelineOf(inputOn(WINTER, [], { over }), 2027);
    expect(empty.map(({ name }) => name)).toEqual(['Bed 1']);
    expect(emptyWords(empty, 2027, false)).toBe('Bed 1 has nothing planned for 2027.');
    expect(emptyWords(plot().beds, 2025, true)).toBe(
      'Bed 1 and Bed 2 have nothing on record for 2025.',
    );
  });

  it('can be any year from the first on record to the next one', () => {
    expect(yearsOf(inputOn(WINTER, [grew('kale', 'Bed 1', 2024)]), 2027)).toEqual([
      2024, 2025, 2026, 2027,
    ]);
    expect(yearsOf(inputOn('2027-04-01', []), 2027)).toEqual([2027, 2028]);
  });
});
