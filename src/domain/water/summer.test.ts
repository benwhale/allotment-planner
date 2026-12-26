/**
 * The starter plot through a recorded growing season. The tables are written to
 * fixtures/summer.txt for people to read: a change in them is a change in what the app says.
 */
import { describe, expect, it } from 'vitest';
import starter from '../../../docs/starter-plot.json';
import { addDays } from '../dates';
import type { Area, Bed, ISODate, Planting, Plot, Tree, WateringEvent } from '../types';
import { type AdvisedBedWater, computePlotWater, plotInfluences, resolveWatering } from '.';
import {
  cropOf,
  makeBed,
  makePlanting,
  meta,
  pouring,
  recordedSummer,
  timelineOf,
} from './fixtures/build';

const plot: Plot = {
  ...meta(),
  ...starter.plot,
  ground: 'grass',
  defaults: { soil: 'loam', wateringMethod: 'can', canLitres: 10, hoseLitresPerMin: 12 },
};
const beds = starter.beds.map((b) => makeBed({ ...(b as Partial<Bed>), id: b.name }));
const trees = starter.trees.map(
  (t, i): Tree => ({ ...meta(), plotId: 'plot', evergreen: false, ...t, id: `tree-${i}` }),
);
const areas = starter.areas.map(
  (a, i): Area => ({ ...meta(), plotId: 'plot', z: i, ...(a as Pick<Area, 'kind' | 'shape'>) }),
);
const influences = plotInfluences(beds, { plot, trees, areas, structures: [] });

const grow = (bedId: string, cropId: string, over: Partial<Planting> = {}) =>
  makePlanting({ bedId, cropId, methodId: 'direct-sow', ...over });
const plantings = [
  grow('Bed 1', 'parsnip', { actual: { sowDirect: '2023-04-05' } }),
  grow('Bed 4', 'lettuce', { actual: { plantOut: '2023-05-08', clear: '2023-07-10' } }),
  grow('Bed 5', 'potato', {
    methodId: 'tubers',
    actual: { plantOut: '2023-04-15', clear: '2023-09-01' },
  }),
  grow('Bed 6', 'purple-sprouting-broccoli', { actual: { plantOut: '2023-06-25' } }),
  grow('Bed 8', 'leek', { actual: { plantOut: '2023-06-20' } }),
  grow('Bed 9', 'tomato', { actual: { plantOut: '2023-05-28', clear: '2023-10-10' } }),
  grow('Rhubarb bed', 'rhubarb', { methodId: 'crowns' }),
  grow('Strawberry bed', 'strawberry', { methodId: 'plants' }),
];
const shown = beds.map((b) => b.id).filter((id) => id !== 'Bed 3' && id !== 'Bed 7');

function waterOn(today: ISODate, waterings: WateringEvent[] = []) {
  const timeline = timelineOf({ weather: recordedSummer(today), today });
  return computePlotWater(timeline, { plot, beds, influences, plantings, cropOf, waterings });
}

const word = { wet: 'wet', fine: 'fine', soon: 'SOON', today: 'TODAY' };
const cell = (w: AdvisedBedWater | undefined) =>
  !w ? '' : w.planted ? `${word[w.state]} ${w.dryness.toFixed(1)}` : `(${w.dryness.toFixed(1)})`;

function table(rows: string[][]): string {
  const widths = rows[0]?.map((_, i) => Math.max(...rows.map((r) => (r[i] ?? '').length))) ?? [];
  return rows
    .map((r) =>
      r
        .map((c, i) => c.padEnd(widths[i] ?? 0))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}

const WEEKS = Array.from({ length: 32 }, (_, i) => addDays('2023-03-20', i * 7));

function rainInWeekTo(date: ISODate): string {
  const from = addDays(date, -6);
  const mm = recordedSummer(date)
    .filter((d) => d.date >= from && d.date <= date)
    .reduce((sum, d) => sum + d.rainMm, 0);
  return `${Math.round(mm)} mm`;
}

describe('the starter plot through a recorded summer', () => {
  const dry = new Map(WEEKS.map((date) => [date, waterOn(date)]));

  // Someone who visits twice a week and does as they are told.
  const waterings: WateringEvent[] = [];
  const kept = new Map<ISODate, Map<string, AdvisedBedWater>>();
  for (let date = '2023-03-20', visit = 0; date <= '2023-10-23'; visit++) {
    const water = waterOn(date, waterings);
    kept.set(date, water);
    for (const w of water.values()) {
      if (w.advice.action !== 'water') continue;
      const poured = resolveWatering({ kind: 'soak' }, w, plot.defaults);
      waterings.push(pouring(date, poured.litres, { bedId: w.bedId, kind: 'soak' }));
    }
    date = addDays(date, visit % 2 === 0 ? 3 : 4);
  }

  it('prints what it said each week', async () => {
    const weekly = (states: typeof dry) =>
      table([
        ['Week to', 'Rain', ...shown],
        ...WEEKS.map((date) => [
          date,
          rainInWeekTo(date),
          ...shown.map((bed) => cell(states.get(date)?.get(bed))),
        ]),
      ]);
    const totals = shown.map((bed) => {
      const own = waterings.filter((w) => w.bedId === bed);
      return `${bed}: ${own.length} soaks, ${own.reduce((sum, w) => sum + w.litres, 0)} litres`;
    });
    const text = [
      'The starter plot through a recorded summer (written by summer.test.ts).',
      '',
      'Dryness runs from 0 (plenty) through 1 (water needed) to 2 (nothing left). Brackets: nothing',
      'there wants water, such as seed potatoes before their shoots are up.',
      'Trees draw on the Fruit bed and Bed 1. Bed 4 is lettuce to 10 July, Bed 5 potatoes to',
      '1 September. Leeks (Bed 8) and broccoli (Bed 6) go in at the end of June. Leeks and rhubarb',
      'can do without once they have settled in. For them it is 1 when they get about a third of',
      'what they would drink.',
      '',
      'IF NOBODY WATERS',
      weekly(dry),
      '',
      'WATERED AS ADVISED, VISITING TWICE A WEEK (state on arrival)',
      weekly(kept),
      '',
      ...totals,
      '',
    ].join('\n');
    await expect(text).toMatchFileSnapshot('./fixtures/summer.txt');
  });

  it('asks for water in the June drought and never in a soaking October', () => {
    const stateOn = (date: ISODate, bed: string) => dry.get(date)?.get(bed)?.state;
    for (const bed of ['Bed 1', 'Bed 5', 'Strawberry bed']) {
      expect(stateOn('2023-05-29', bed)).toBe('today');
      expect(stateOn('2023-10-23', bed)).toBe('wet');
    }
    // Rhubarb can do without for four weeks longer, but not all summer.
    expect(['2023-05-29', '2023-06-26'].map((date) => stateOn(date, 'Rhubarb bed'))).toEqual([
      'fine',
      'today',
    ]);
  });

  it('keeps grown crops out of trouble for someone who does as it says', () => {
    /** How far a bed went past the point of needing water, over the main season. */
    const wentShort = (states: ReturnType<typeof waterOn> | undefined, bed: string) => {
      const days = (states?.get(bed)?.series ?? []).filter(
        (d) => d.date >= '2023-05-15' && d.date <= '2023-09-01',
      );
      return days.reduce((sum, d) => sum + Math.max(0, d.dryness - 1), 0) / days.length;
    };
    const soaks = (bed: string) => waterings.filter((w) => w.bedId === bed).length;
    for (const bed of ['Bed 1', 'Bed 5', 'Rhubarb bed']) {
      expect(wentShort(dry.get('2023-10-23'), bed)).toBeGreaterThan(0.1);
      expect(wentShort(kept.get('2023-10-23'), bed)).toBeLessThan(0.02);
      expect(soaks(bed)).toBeGreaterThanOrEqual(4);
      expect(soaks(bed)).toBeLessThanOrEqual(14); // about weekly in dry spells, not daily
    }
    expect(soaks('Rhubarb bed')).toBeLessThan(soaks('Bed 1') / 2);
  });

  it('never asks for water where nothing grows', () => {
    for (const states of [...dry.values(), ...kept.values()]) {
      expect(states.get('Bed 2')).toMatchObject({ planted: false, needLitres: 0 });
      expect(['wet', 'fine']).toContain(states.get('Bed 2')?.state);
    }
  });
});
