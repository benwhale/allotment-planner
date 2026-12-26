import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { forecastInShort, plotForecasts } from '@/domain/forecast';
import type { Harvest, ISODate, Planting, Tree } from '@/domain/types';
import { aTree, crop, frost, grew, planned, plot } from '@/test/drafting';
import { byCrop, type TimelineInput, timelineOf, yearsOf } from './model';
import { emptyWords } from './words';

const WINTER = '2026-12-26';

interface Known {
  trees?: Tree[];
  harvests?: Harvest[];
  over?: Partial<ReturnType<typeof plot>>;
}

function inputOn(today: ISODate, plantings: Planting[], known: Known = {}): TimelineInput {
  const { trees = [], harvests = [], over = {} } = known;
  const { beds } = plot(over);
  const forecasts = plotForecasts(
    { beds, plantings, trees, harvests, observations: [], problemLogs: [] },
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
    expect(row).toMatchObject({ words: 'Too young to pick from that year.', spans: [] });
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
