import { describe, expect, it } from 'vitest';
import { drawGlyph, STAGES } from '../art';
import { segments } from '../art/testing/path';
import { GlyphKeySchema } from '../domain/types';
import { plantsOf } from './dev/fixtures';
import { drawnCm, plantPaths, relativePath, ringCm, turnsFor } from './plants';
import { jitter } from './scene';
import type { PlantLook } from './types';

/** Every point of a relative path, handles too, in the order it was written. */
function pointsOf(d: string): number[] {
  const points: number[] = [];
  let [x, y] = [0, 0];
  let start = [x, y];
  for (const [, letter = '', body = ''] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    // Numbers may follow each other with only a sign or a point between them.
    const v = (body.match(/-?(?:\d+(?:\.\d+)?|\.\d+)/g) ?? []).map(Number);
    const [ox, oy] = letter === 'M' ? [0, 0] : [x, y];
    if (letter === 'z') [x = 0, y = 0] = start;
    else if (letter === 'h') x += v[0] ?? 0;
    else {
      const from = letter === 'a' ? v.slice(-2) : v;
      if (letter === 'a') points.push(...v.slice(0, 5));
      points.push(...from.map((value, i) => value + (i % 2 === 0 ? ox : oy)));
      [x = 0, y = 0] = points.slice(-2);
    }
    if (letter === 'm' || letter === 'M') start = [x, y];
  }
  return points;
}
const absolute = (d: string): number[] =>
  segments(d).flatMap(({ letter, values }) => (letter === 'h' ? [] : values));

describe('relativePath', () => {
  it('writes every drawing of the art library as it is, wherever it is put down', () => {
    for (const glyph of GlyphKeySchema.options) {
      for (const stage of STAGES) {
        for (const { d } of drawGlyph(glyph, stage, 60, 3).layers) {
          const [before, after] = [absolute(d), pointsOf(`M0 0${relativePath(d)}`).slice(2)];
          expect(after).toHaveLength(before.length);
          const worst = Math.max(...before.map((v, i) => Math.abs(v - (after[i] ?? 1e9))));
          expect(worst, `${glyph} ${stage}`).toBeLessThan(0.15); // hundredths of a plant
        }
      }
    }
  });

  it('scales the drawing, but not a dot, which would vanish', () => {
    expect(relativePath('M10 20L30 20', 0.5)).toBe('m5 10l10 0');
    expect(relativePath('M10 20h.1', 0.5)).toBe('m5 10h.1');
    expect(relativePath('M0 0A10 10 0 0 1 20 0z', 1.1)).toBe('m0 0a11 11 0 0 1 22 0z');
  });

  it('stops at a command it does not know', () => {
    expect(() => relativePath('M0 0S1 1 2 2')).toThrow(/"S"/);
  });
});

describe('drawnCm', () => {
  it('goes by the drawing, which grows with the stage', () => {
    const look = plantsOf({ glyph: 'brassica', spreadCm: 60 });
    const wide = STAGES.map((stage) => drawnCm({ ...look, stage }));
    expect(wide[0]).toBeLessThan(20);
    expect(wide[3]).toBeGreaterThan(45);
    // A perennial at rest is as wide as ever, and drawn small.
    expect(drawnCm({ ...look, stage: 0, plantCm: 60 })).toBe(wide[0]);
  });

  it('leaves out the earth that is drawn up over potatoes', () => {
    const shoots = plantsOf({ glyph: 'potato', stage: 1, spreadCm: 50 });
    expect(drawnCm(shoots)).toBeLessThan(15);
  });

  it('goes by the ring round a plant that is still to come', () => {
    expect(drawnCm(plantsOf({ planned: true, stage: 0, plantCm: 33 }))).toBe(33);
  });
});

describe('ringCm', () => {
  const inRows = (apart: number) =>
    [0, 1, 2, 3].map((i) => ({ x: (i % 2) * apart, y: i < 2 ? 0 : 75, row: i < 2 ? 0 : 1 }));

  it('is the room that a plant will need, as far as its neighbours leave it', () => {
    expect(ringCm({ positions: inRows(60), plantCm: 40 })).toBe(40);
    expect(ringCm({ positions: inRows(30), plantCm: 40 })).toBeLessThan(30);
    expect(ringCm({ positions: inRows(60).slice(0, 1), plantCm: 40 })).toBe(40);
  });

  it('finds the nearest neighbour, whichever way the rows run', () => {
    const slowly = (spots: readonly { x: number; y: number }[]) =>
      Math.min(
        ...spots.flatMap((p, i) => spots.slice(0, i).map((q) => Math.hypot(p.x - q.x, p.y - q.y))),
      );
    for (const [along, between, shift] of [
      [30, 26, 15], // each plant stands in the gap of the row before
      [25, 60, 0],
      [70, 20, 5],
    ] as const) {
      const spots = Array.from({ length: 60 }, (_, i) => {
        const row = Math.floor(i / 12);
        return { x: (i % 12) * along + (row % 2) * shift, y: row * between, row };
      });
      const turned = spots.map(({ x, y, row }) => ({ x: y, y: x, row }));
      for (const positions of [spots, turned]) {
        expect(ringCm({ positions, plantCm: 500 })).toBeCloseTo(slowly(positions) * 0.94);
      }
    }
  });

  it('is nothing for what will be scattered', () => {
    const positions = inRows(60).map(({ x, y }) => ({ x, y }));
    expect(ringCm({ positions, plantCm: 40 })).toBe(0);
  });
});

describe('turnsFor', () => {
  it('gives plants that touch different turns', () => {
    const places = Array.from({ length: 60 }, (_, i) => ({
      x: (i % 10) * 9,
      y: 9 * ((i / 10) | 0),
    }));
    const turns = turnsFor(places, 10);
    places.forEach((p, i) => {
      places.forEach((q, j) => {
        if (i === j || Math.hypot(p.x - q.x, p.y - q.y) >= 10) return;
        expect(turns[i]).not.toBe(turns[j]);
      });
    });
    expect(new Set(turns).size).toBeLessThanOrEqual(4);
  });

  it('takes one turn when nothing touches', () => {
    expect(
      turnsFor(
        [0, 20, 40].map((x) => ({ x, y: 0 })),
        10,
      ),
    ).toEqual([0, 0, 0]);
  });
});

describe('plantPaths', () => {
  const choose = (n: number) => jitter(7, n);
  const crowd = (count: number, apart: number) =>
    Array.from({ length: count }, (_, i) => ({
      x: (i % 20) * apart,
      y: Math.floor(i / 20) * apart,
      row: Math.floor(i / 20),
    }));

  it('needs only a few paths, however many plants there are', () => {
    const paths = (count: number) =>
      plantPaths(plantsOf({ positions: crowd(count, 30), spreadCm: 25 }), 0, choose).plants.length;
    expect(paths(200)).toBeLessThanOrEqual(paths(40));
    expect(paths(200)).toBeLessThan(40);
  });

  it('paints the shadows under all of the plants, and ridges and covers apart from both', () => {
    const positions = crowd(40, 25);
    const parts = (glyph: PlantLook['glyph'], stage: PlantLook['stage'] = 3) => {
      const look = plantsOf({ glyph, stage, positions, spreadCm: 40 });
      const { earth, plants } = plantPaths(look, 0, choose);
      const shadows = plants.map((p) => /shadow/.test(JSON.stringify(p)));
      return { earth, shadows };
    };
    const { earth, shadows } = parts('potato');
    expect(earth.map((p) => p.fill)).toEqual(['var(--art-earth)']);
    expect(shadows.filter(Boolean).length).toBeGreaterThan(0);
    expect(shadows.lastIndexOf(true)).toBeLessThan(shadows.indexOf(false));
    expect(parts('green-manure').earth).toHaveLength(1);
    expect(parts('brassica', 0).earth).toHaveLength(1); // seeds, under earth that has been raked
    expect(parts('brassica').earth).toEqual([]);
  });

  it('puts each plant where it stands, turned with its bed', () => {
    const positions = [{ x: 100, y: 0, row: 0 }];
    const first = (turnDeg: number) => {
      const [path] = plantPaths(plantsOf({ positions, spreadCm: 50 }), turnDeg, choose).plants;
      return path?.d
        .match(/^M(-?[\d.]+) ?(-?[\d.]+)/)
        ?.slice(1)
        .map(Number);
    };
    expect(first(0)).toEqual([200, 0]); // hundredths of the plant's width
    expect(first(90)).toEqual([0, 200]);
  });

  it('keeps what it has made, and makes it again only when the picture is another', () => {
    const look = plantsOf({ positions: crowd(20, 30) });
    const before = plantPaths(look, 0, choose);
    expect(plantPaths({ ...look, plantCm: look.plantCm + 1 }, 0, choose)).toBe(before);
    expect(plantPaths({ ...look, stage: 1 }, 0, choose)).not.toBe(before);
    expect(plantPaths(look, 90, choose)).not.toBe(before);
    expect(plantPaths(look, 0, choose)).toBe(before);
  });
});
