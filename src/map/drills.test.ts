import { describe, expect, it } from 'vitest';
import { contains } from '../domain/geometry';
import { GlyphKeySchema, type Rect } from '../domain/types';
import { drillsOf, drillTones } from './drills';
import type { GrowthStage, PlantSpot } from './types';

/** Rows of plants along x, from 10 cm in. */
const rows = (count: number, plants: number, inRow: number, between: number): PlantSpot[] =>
  Array.from({ length: count * plants }, (_, i) => ({
    x: 10 + (i % plants) * inRow,
    y: 10 + Math.floor(i / plants) * between,
    row: Math.floor(i / plants),
  }));
/** Both ends of every stroke. A dot has no second point. */
const strokes = (d: string) =>
  [...d.matchAll(/M([\d.-]+) ([\d.-]+)(?:L([\d.-]+) ([\d.-]+))?/g)].map((m) =>
    m.slice(1).map(Number),
  );

describe('drillsOf', () => {
  it('draws a line for each row, at the true distance between them', () => {
    const { lines, lineCm } = drillsOf({
      positions: rows(3, 20, 10, 40),
      plantCm: 10,
      spreadCm: 15,
    });
    expect(strokes(lines).map(([, y]) => y)).toEqual([10, 50, 90]);
    expect(strokes(lines).map(([, , , y]) => y)).toEqual([10, 50, 90]);
    expect(lineCm).toBe(6);
  });

  it('leaves soil in sight between rows that stand close', () => {
    const { lineCm } = drillsOf({ positions: rows(4, 9, 30, 15), plantCm: 30, spreadCm: 30 });
    expect(lineCm).toBe(9);
  });

  it('stays visible when nothing is up yet', () => {
    const sown = drillsOf({ positions: rows(2, 30, 5, 30), plantCm: 0, spreadCm: 15 });
    expect(sown.lineCm).toBeGreaterThanOrEqual(4);
    expect(strokes(sown.lines)).toHaveLength(2);
  });

  it('spaces its dashes by the plants, but never so close that they run together', () => {
    const count = (inRow: number, plants: number) =>
      strokes(drillsOf({ positions: rows(1, plants, inRow, 30), plantCm: 15, spreadCm: 15 }).dashes)
        .length;
    expect(count(20, 6)).toBe(6);
    expect(count(5, 30)).toBeLessThan(12);
  });

  it('keeps each line, and its round ends, off the boards', () => {
    const soil: Rect = { type: 'rect', x: 5, y: 5, w: 190, h: 90 };
    const positions = rows(2, 10, 20, 60).map((p) => ({ ...p, x: p.x + 2 }));
    const { lines, lineCm } = drillsOf({ positions, plantCm: 40, spreadCm: 40 }, soil);
    expect(lineCm).toBeGreaterThan(20);
    for (const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] of strokes(lines)) {
      expect(contains(soil, { x: x1 - lineCm / 2, y: y1 })).toBe(true);
      expect(contains(soil, { x: x2 + lineCm / 2, y: y2 })).toBe(true);
    }
  });

  it('ends a line where the row has a gap', () => {
    const positions = rows(1, 12, 20, 30).filter((_, i) => i !== 5 && i !== 6);
    const { lines } = drillsOf({ positions, plantCm: 15, spreadCm: 15 });
    expect(strokes(lines)).toHaveLength(2);
  });

  it('marks small plants that stand far apart one by one', () => {
    const young = { positions: rows(2, 4, 70, 60), plantCm: 12, spreadCm: 70 };
    expect(strokes(drillsOf(young).lines)).toHaveLength(8);
    // Grown, they meet, and are a row.
    expect(strokes(drillsOf({ ...young, plantCm: 65 }).lines)).toHaveLength(2);
  });

  it('draws a dot that can be seen, with a pale one in it, however small the plant', () => {
    const strawberries = { positions: rows(2, 4, 45, 75), spreadCm: 30 };
    const [asleep, awake] = [6, 20].map((plantCm) => drillsOf({ ...strawberries, plantCm }));
    expect(asleep).toMatchObject({ isDotted: true, lineCm: 14 });
    expect(asleep?.dashes).toBe(asleep?.lines);
    expect(asleep?.dashCm).toBeLessThan(asleep?.lineCm ?? 0);
    expect(awake?.lineCm).toBeGreaterThan(14);
  });

  it('dots what was scattered', () => {
    const positions = rows(5, 5, 20, 20).map(({ x, y }) => ({ x, y }));
    const { lines } = drillsOf({ positions, plantCm: 8, spreadCm: 25 });
    expect(strokes(lines)).toHaveLength(25);
  });

  it('gives what is only planned dashes and nothing else, however it will stand', () => {
    const scattered = rows(5, 5, 20, 20).map(({ x, y }) => ({ x, y }));
    for (const [positions, dashes] of [
      [rows(2, 10, 20, 40), 20],
      [rows(2, 4, 70, 60), 8], // far enough apart to be dots, once they are in the ground
      [scattered, 25],
      [rows(1, 1, 10, 10), 1],
    ] as const) {
      const look = { positions, plantCm: 20, spreadCm: 25 };
      expect(drillsOf(look).lines).not.toBe('');
      const planned = drillsOf({ ...look, planned: true });
      expect(planned).toMatchObject({ isDotted: false, lines: '' });
      const lengths = strokes(planned.dashes).map(([x1 = 0, , x2 = 0]) => x2 - x1);
      expect(lengths).toHaveLength(dashes);
      expect(Math.min(...lengths)).toBeGreaterThan(planned.dashCm * 1.5);
    }
  });

  it('keeps the dashes of what will be scattered off the boards', () => {
    const soil: Rect = { type: 'rect', x: 15, y: 5, w: 90, h: 90 };
    const positions = rows(5, 5, 20, 20).map(({ x, y }) => ({ x, y }));
    const { dashes } = drillsOf({ positions, plantCm: 20, spreadCm: 25, planned: true }, soil);
    expect(strokes(dashes)).toHaveLength(20);
    for (const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] of strokes(dashes)) {
      expect(contains(soil, { x: x1, y: y1 }) && contains(soil, { x: x2, y: y2 })).toBe(true);
    }
  });

  it('makes them shorter in a bed that is too narrow for any', () => {
    const soil: Rect = { type: 'rect', x: 5, y: 5, w: 15, h: 90 };
    const positions = rows(5, 1, 18, 20).map(({ y }) => ({ x: 8, y }));
    const { dashes } = drillsOf({ positions, plantCm: 20, spreadCm: 25, planned: true }, soil);
    const lengths = strokes(dashes).map(([x1 = 0, , x2 = 0]) => x2 - x1);
    expect(lengths).toHaveLength(5);
    expect(Math.min(...lengths)).toBeGreaterThan(3);
  });

  it('draws a single plant, and nothing for none', () => {
    const one = drillsOf({ positions: rows(1, 1, 10, 10), plantCm: 40, spreadCm: 40 });
    expect(one.lines).not.toBe('');
    expect(drillsOf({ positions: [], plantCm: 40, spreadCm: 40 }).lines).toBe('');
  });

  it('writes only numbers', () => {
    for (const [count, plants] of [
      [1, 1],
      [1, 2],
      [3, 1],
      [2, 9],
    ] as const) {
      const { lines, dashes, lineCm, dashCm } = drillsOf({
        positions: rows(count, plants, 12, 20),
        plantCm: 9,
        spreadCm: 12,
      });
      expect(`${lines}${dashes}${lineCm}${dashCm}`).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
});

describe('drillTones', () => {
  it('has a deep and a pale tone for every kind of plant, and one pair for bare drills', () => {
    const stages: GrowthStage[] = [1, 4];
    for (const glyph of GlyphKeySchema.options) {
      for (const stage of stages) {
        const [deep, pale] = drillTones({ glyph, stage });
        expect(deep).toBeTruthy();
        expect(pale).not.toBe(deep);
      }
      expect(drillTones({ glyph, stage: 0 })).toEqual(['earthDeep', 'strawLight']);
    }
  });
});
