import { describe, expect, it } from 'vitest';
import { contains, localBedShape } from '@/domain/geometry';
import { growthOn, methodOf, planFrom } from '@/domain/schedule';
import { frost, leek, lettuce, phacelia, rhubarb, runnerBean } from '@/domain/schedule/test-crops';
import type { Shape, Support } from '@/domain/types';
import type { Grown } from './grown';
import { looksOn } from './looks';
import { aBed, aGrown, libraryCrop } from './test-grown';

const today = '2027-01-05';
const on = (date: string, ...all: Grown[]) => looksOn(all, [aBed], date);
const strip = (x: number): Shape => ({ type: 'rect', x, y: 0, w: 75, h: 120 });

describe('what the map draws', () => {
  it('shows every plant at its true spacing, growing as the year goes on', () => {
    const planted = aGrown('2027-06-05', leek, {
      actual: { sowIndoors: '2027-02-20', plantOut: '2027-06-02' },
    });
    const [june, september, december] = ['2027-06-10', '2027-09-01', '2027-12-20'].map(
      (date) => on(date, planted)[0],
    );
    expect(june?.positions).toHaveLength(80);
    expect(june?.positions.slice(0, 2)).toEqual([
      { x: 7.5, y: 15, row: 0 },
      { x: 22.5, y: 15, row: 0 },
    ]);
    expect(june).toMatchObject({ cropName: 'Leeks', bedId: 'bed' });
    expect(june?.planned).toBeUndefined();
    expect([june, september, december].map((l) => l?.stage)).toEqual([2, 3, 4]);
    const widths = [june, september, december].map((l) => l?.plantCm ?? 0);
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
  });

  it('is empty before a crop goes in and after it comes out, apart from what is to come', () => {
    const cleared = aGrown('2027-12-20', leek, {
      actual: { plantOut: '2027-06-02', clear: '2027-12-01' },
    });
    expect(on('2027-06-01', cleared)).toMatchObject([{ planned: true }]);
    expect(on('2026-06-02', cleared)).toHaveLength(1);
    expect(on('2026-06-01', cleared)).toEqual([]); // more than a year before
    expect(on('2027-11-30', cleared)).toHaveLength(1);
    expect(on('2027-12-01', cleared)).toEqual([]);
  });

  it('names what is to come with its month, and only the first of it on the same ground', () => {
    const leeks = aGrown(today, leek, { id: 'leeks' });
    const rhubarbs = aGrown(today, rhubarb, {
      id: 'rhubarb',
      plan: { plantOut: { from: '2027-03-01', to: '2027-03-14' } },
    });
    expect(on(today, leeks, rhubarbs)).toMatchObject([
      { cropName: 'Rhubarb in March', planned: true },
    ]);
  });

  // The library's own, because the made-up crops have no heights.
  const beansWith = (support?: Support): Grown => ({
    ...aGrown(today, runnerBean, { id: 'beans', ...(support && { support }) }),
    crop: libraryCrop('runner-bean'),
  });
  it('says what holds a crop up, from the day it is planned', () => {
    const [usual] = on(today, beansWith());
    expect(usual?.held?.kind).toBe('double-row');
    expect(usual?.held?.pieces).toHaveLength(1);
    const [round] = on(today, beansWith('wigwam'));
    expect(round?.held?.pieces.length).toBeGreaterThan(1);
    // The plants stand at the feet of the canes.
    const feet = round?.held?.pieces.flatMap((piece) => piece.feet);
    expect(feet).toHaveLength(round?.positions.length ?? 0);
    for (const none of ['none', 'existing'] as const) {
      expect(on(today, beansWith(none))[0]?.held).toBeUndefined();
    }
    expect(on(today, aGrown(today, leek))[0]?.held).toBeUndefined();
  });

  it('gives the same support again while only the day changes', () => {
    const beans = beansWith();
    expect(on(today, beans)[0]?.held).toBeDefined();
    expect(on(today, beans)[0]?.held).toBe(on('2027-01-06', beans)[0]?.held);
  });

  it('shows sowings side by side, each at its own stage', () => {
    const method = methodOf(lettuce, 'direct-sow');
    const sowing = (n: number, date: string) =>
      aGrown('2027-05-20', lettuce, {
        id: `s${n}`,
        region: strip(n * 75),
        plan: planFrom({ crop: lettuce, method }, { from: date, to: date }, frost),
        actual: date < '2027-05-20' ? { sowDirect: date } : {},
      });
    const looks = on(
      '2027-05-20',
      sowing(0, '2027-04-01'),
      sowing(1, '2027-05-18'),
      sowing(2, '2027-06-05'),
    );
    expect(looks.map((l) => l.planned ?? false)).toEqual([false, false, true]);
    expect(looks[0]?.stage).toBeGreaterThan(looks[1]?.stage ?? 9);
    expect(looks[1]?.stage).toBe(0);
    expect(looks[2]?.cropName).toBe('Hearting lettuce in June');
  });

  it('draws a crop as it looks while it is picked, not as it looks when that is over', () => {
    const stageOf = (date: string, grown: Grown) => on(date, grown)[0]?.stage;
    const lettuces = aGrown('2027-07-01', lettuce, { actual: { sowDirect: '2027-04-01' } });
    expect(growthOn(lettuces.planting, '2027-07-01', lettuces.ctx)?.stage).toBe(4);
    expect(stageOf('2027-07-01', lettuces)).toBe(3); // its last stage is a lettuce that has bolted
  });

  it('scatters a green manure over its ground, always in the same way', () => {
    const manure = () =>
      aGrown('2027-05-20', phacelia, { layout: 'broadcast', actual: { sowDirect: '2027-05-01' } });
    const [a] = on('2027-05-20', manure());
    const [b] = on('2027-05-20', manure());
    expect(a?.positions.length).toBeGreaterThan(30);
    expect(a?.positions.length).toBeLessThanOrEqual(240);
    expect(a?.positions).toEqual(b?.positions);
    const ground = localBedShape(aBed.shape);
    expect(a?.positions.every((p) => contains(ground, p))).toBe(true);
    // Not a grid.
    expect(new Set(a?.positions.map((p) => p.y)).size).toBeGreaterThan(20);
  });

  it('leaves out what failed, what lapsed and what has no bed', () => {
    expect(
      on(
        '2027-09-01',
        aGrown('2027-09-01', leek, { failed: true }),
        aGrown('2027-12-01', leek),
        aGrown('2027-09-01', leek, { bedId: null, actual: { sowIndoors: '2027-03-01' } }),
      ),
    ).toEqual([]);
  });
});
