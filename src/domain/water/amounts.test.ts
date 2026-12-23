import { describe, expect, it } from 'vitest';
import { cansFor, resolveWatering, spreadGaugeTotal, surfaceHistory } from '.';
import { amend, makeBed, steady } from './fixtures/build';

const defaults = {
  soil: 'loam',
  wateringMethod: 'can',
  canLitres: 10,
  hoseLitresPerMin: 12,
} as const;
const water = { soakLitres: 72, wateredAreaM2: 3.6 };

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

  it('a soak on full soil still means something was poured', () => {
    expect(resolveWatering({ kind: 'soak' }, { ...water, soakLitres: 0 }, defaults).litres).toBe(
      20,
    );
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

describe('spreadGaugeTotal', () => {
  const weather = steady({
    from: '2026-06-01',
    to: '2026-06-05',
    rain: { '2026-06-02': 6, '2026-06-04': 2 },
  });

  it('shares a total out as the rain fell', () => {
    const spread = spreadGaugeTotal({
      totalMm: 12,
      from: '2026-06-01',
      to: '2026-06-05',
      weather,
    });
    expect(spread.map((d) => d.mm)).toEqual([0, 9, 0, 3, 0]);
  });

  it('puts rain that no model saw on the last day', () => {
    const spread = spreadGaugeTotal({
      totalMm: 5,
      from: '2026-06-05',
      to: '2026-06-07',
      weather,
    });
    expect(spread.map((d) => d.mm)).toEqual([0, 0, 5]);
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
