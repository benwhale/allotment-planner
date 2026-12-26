import { describe, expect, it } from 'vitest';
import type { Plot } from '../types';
import {
  cansFor,
  choiceOf,
  howMany,
  litresIn,
  minutesOf,
  resolveWatering,
  surfaceHistory,
  unitsFor,
  usualSoak,
} from '.';
import { amend, makeBed } from './fixtures/build';

const defaults = {
  soil: 'loam',
  wateringMethod: 'can',
  canLitres: 10,
  hoseLitresPerMin: 12,
} as const;
const water = { needLitres: 0, soakLitres: 72, wateredAreaM2: 3.6 };

describe('resolveWatering', () => {
  it('turns what was tapped into litres', () => {
    const litres = (...args: Parameters<typeof resolveWatering>) => resolveWatering(...args).litres;
    expect(litres({ kind: 'soak' }, water, defaults)).toBe(72);
    expect(litres({ kind: 'light' }, water, defaults)).toBe(20);
    expect(litres({ kind: 'cans', cans: 3 }, water, defaults)).toBe(30);
    expect(litres({ kind: 'litres', litres: 45 }, water, defaults)).toBe(45);
    expect(resolveWatering({ kind: 'minutes', minutes: 5 }, water, defaults)).toEqual({
      kind: 'minutes',
      litres: 60,
      method: 'hose',
    });
  });

  it('minutes belong to the hose, unless the user waters with a drip line', () => {
    const method = (wateringMethod: 'can' | 'hose' | 'drip') =>
      resolveWatering({ kind: 'minutes', minutes: 5 }, water, { ...defaults, wateringMethod })
        .method;
    expect([method('can'), method('hose'), method('drip')]).toEqual(['hose', 'hose', 'drip']);
  });

  it('a soak is what the bed asks for, when it asks for less than all of it', () => {
    expect(resolveWatering({ kind: 'soak' }, { ...water, needLitres: 13 }, defaults).litres).toBe(
      13,
    );
  });

  it('a light watering is never more than a soak, and neither is ever nothing', () => {
    const both = (needLitres: number, wateredAreaM2: number) =>
      (['soak', 'light'] as const).map(
        (kind) =>
          resolveWatering({ kind }, { needLitres, soakLitres: 90, wateredAreaM2 }, defaults).litres,
      );
    expect(both(12, 0.72)).toEqual([12, 4]);
    expect(both(3.4, 0.72)).toEqual([4, 3]);
    expect(both(0.45, 0.18)).toEqual([1, 1]);
  });

  it('a soak on full soil still means something was poured', () => {
    expect(resolveWatering({ kind: 'soak' }, { ...water, soakLitres: 0 }, defaults).litres).toBe(
      20,
    );
  });
});

describe('usualSoak', () => {
  it('is 20 mm over the whole bed, for want of any weather to go by', () => {
    const soak = usualSoak(makeBed(), defaults);
    expect(resolveWatering({ kind: 'soak' }, soak, defaults).litres).toBe(80); // 72 and the spills
    expect(resolveWatering({ kind: 'light' }, soak, defaults).litres).toBe(20);
  });
});

describe('cansFor', () => {
  it.each([
    [0, 0],
    [3, 1],
    [20, 2],
    [22, 2],
    [26, 3],
  ])('%i litres is %i cans', (litres, cans) => {
    expect(cansFor(litres, 10)).toBe(cans);
  });
});

describe('unitsFor', () => {
  it('counts in what the plot is watered with, there and back', () => {
    const hose = { ...defaults, wateringMethod: 'hose' } as const;
    expect([0, 3, 38, 42, 43].map((litres) => unitsFor(litres, defaults))).toEqual([0, 1, 4, 4, 5]);
    expect([0, 3, 38, 60].map((litres) => unitsFor(litres, hose))).toEqual([0, 1, 3, 5]);
    for (const by of [defaults, hose]) {
      expect(unitsFor(litresIn(7, by), by)).toBe(7);
      expect(resolveWatering(choiceOf(7, by), water, by).litres).toBe(litresIn(7, by));
    }
  });

  it('comes to the same for a need as for the litres that are written down for it', () => {
    const drip = { ...defaults, wateringMethod: 'drip', hoseLitresPerMin: 2 } as const;
    // 72.14 litres are 7 cans and a bit over 2 litres, and are written down as 73.
    const needs = [0.4, 1, 12.5, 32.5, 72.02, 72.14, 72.5, 79.94, 82.51];
    for (const by of [defaults, { ...defaults, canLitres: 5 }, drip]) {
      for (const needLitres of needs) {
        const { litres } = resolveWatering({ kind: 'soak' }, { ...water, needLitres }, by);
        expect(unitsFor(litres, by), `${needLitres} litres`).toBe(unitsFor(needLitres, by));
      }
    }
    expect([72.02, 72.14].map((litres) => unitsFor(litres, defaults))).toEqual([7, 8]);
  });
});

describe('surfaceHistory', () => {
  it('reads the ledger by date', () => {
    const on = surfaceHistory(makeBed({ cover: 'open', mulch: 'straw' }), [
      amend('2026-05-20', 'uncovered'),
      amend('2026-04-01', 'covered', { cover: 'fleece' }),
      amend('2026-04-01', 'manure'),
    ]);
    expect(on('2026-03-31')).toEqual({ cover: 'open', mulch: 'straw' });
    expect(on('2026-04-01').cover).toBe('fleece');
    expect(on('2026-05-20').cover).toBe('open');
  });
});

describe('howMany', () => {
  it('counts back from litres, when that comes out as it was poured', () => {
    expect(howMany(30, 10)).toBe(3);
    // Litres are stored whole: 3 minutes at 12.5 litres are kept as 38.
    expect(howMany(38, 12.5)).toBe(3);
    expect(howMany(45, 10)).toBeNull();
    expect(howMany(0, 10)).toBeNull();
  });
});

describe('minutesOf', () => {
  it('goes by the flow in Settings, which is that of the hose or of the drip line', () => {
    const [hose, drip] = (['hose', 'drip'] as const).map((method) => ({ litres: 60, method }));
    const minutes = (over: Partial<Plot['defaults']> = {}) =>
      [hose, drip].map((poured) => poured && minutesOf(poured, { ...defaults, ...over }));
    expect(minutes()).toEqual([5, null]);
    expect(minutes({ wateringMethod: 'drip', hoseLitresPerMin: 2 })).toEqual([null, 30]);
  });
});
