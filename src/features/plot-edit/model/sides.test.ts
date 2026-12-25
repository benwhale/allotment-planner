import { describe, expect, it } from 'vitest';
import { bounds, outline } from '@/domain/geometry';
import type { Polygon } from '@/domain/types';
import { type Ell, ellOf, formOf, missingCorner, withMissing } from './form';
import {
  lengthOf,
  letterOf,
  MOST_CORNERS,
  withCornerAdded,
  withoutCorner,
  withSideLength,
} from './sides';

const polygon = (points: [number, number][], rotationDeg?: number): Polygon => ({
  type: 'polygon',
  points,
  ...(rotationDeg && { rotationDeg }),
});
const fruitBed = polygon([
  [0, 0],
  [800, 0],
  [800, 250],
  [300, 250],
  [300, 340],
  [0, 340],
]);
const odd = polygon([
  [0, 0],
  [300, 0],
  [240, 120],
  [0, 120],
]);
const lengths = (shape: Polygon | null) => shape?.points.map((_, side) => lengthOf(shape, side));
const sideOf = (letter: string) => letter.charCodeAt(0) - 65;
/** Types what a tape says, one side after the other. */
function typed(from: Polygon, values: Record<string, number>, turn: 0 | 90 = 0) {
  const done: number[] = [];
  let shape: Polygon | null = from;
  for (const [letter, cm] of Object.entries(values)) {
    shape = shape && withSideLength(shape, sideOf(letter), cm, { typed: done, turn });
    done.push(sideOf(letter));
  }
  return shape;
}

describe('the sides', () => {
  it('have letters and lengths', () => {
    expect([0, 5].map(letterOf)).toEqual(['A', 'F']);
    expect(lengths(fruitBed)).toEqual([800, 250, 500, 90, 300, 340]);
    expect(lengths(odd)).toEqual([300, 134, 240, 120]);
  });
});

describe('a side with another length', () => {
  it('takes the square side beside it along, and leaves the others alone', () => {
    expect(lengths(typed(fruitBed, { A: 900 }))).toEqual([900, 250, 600, 90, 300, 340]);
    expect(bounds(typed(fruitBed, { A: 900 }) as Polygon)).toMatchObject({ x: 0, w: 900 });
    expect(formOf(typed(fruitBed, { A: 900 }) as Polygon)).toBe('ell');
  });

  it('leaves the size of the whole as it is where it can', () => {
    // B could move the top as well, and C the right end.
    expect(lengths(typed(fruitBed, { B: 200 }))).toEqual([800, 200, 500, 140, 300, 340]);
    expect(lengths(typed(fruitBed, { C: 450 }))).toEqual([800, 250, 450, 90, 350, 340]);
  });

  it('leaves alone what was typed before', () => {
    // The tape goes round once, and every length is as it was read.
    const read = { A: 780, B: 240, C: 510, D: 85, E: 270, F: 325 };
    expect(lengths(typed(fruitBed, read))).toEqual(Object.values(read));
    const theOtherWay = { F: 325, E: 270, D: 85, C: 510, B: 240, A: 780 };
    expect(lengths(typed(fruitBed, theOtherWay))).toEqual(Object.values(read));
  });

  it('moves the end that is seen on the right or at the bottom', () => {
    const plain = polygon([
      [100, 100],
      [400, 100],
      [400, 220],
      [100, 220],
    ]);
    expect(bounds(typed(plain, { A: 320 }) as Polygon)).toMatchObject({ x: 100, w: 320 });
    expect(bounds(typed(plain, { C: 320 }) as Polygon)).toMatchObject({ x: 100, w: 320 });
    expect(bounds(typed(plain, { B: 140 }) as Polygon)).toMatchObject({ y: 100, h: 140 });
    // On a map that is turned a quarter, the bottom of the plot is seen on the left.
    expect(bounds(typed(plain, { B: 140 }, 90) as Polygon)).toMatchObject({ y: 80, h: 140 });
    expect(bounds(typed(plain, { D: 140 }, 90) as Polygon)).toMatchObject({ y: 80, h: 140 });
    expect(bounds(typed(plain, { A: 320 }, 90) as Polygon)).toMatchObject({ x: 100, w: 320 });
  });

  it('moves a corner along a side that is not square to the next', () => {
    const longer = typed(odd, { B: 200 }) as Polygon;
    expect(lengthOf(longer, 1)).toBe(200);
    expect(longer.points[1]).toEqual([300, 0]);
    // The other end would have been at the bottom, where a square side stands on the last one.
    expect(longer.points[3]).toEqual([0, 120]);
  });

  it('is as long as was typed, to the centimetre, at any slant', () => {
    for (let cm = 100; cm < 160; cm++) {
      expect(lengthOf(typed(odd, { B: cm }) as Polygon, 1)).toBe(cm);
    }
  });

  it('stays where it is on a bed that is turned', () => {
    const turned = { ...fruitBed, rotationDeg: 30 };
    const next = typed(turned, { A: 900 }) as Polygon;
    const [before, after] = [outline(turned), outline(next)];
    // Everything but the side that moved.
    for (const corner of [0, 3, 4, 5]) {
      expect(after[corner]?.x).toBeCloseTo(before[corner]?.x ?? 0, 0);
      expect(after[corner]?.y).toBeCloseTo(before[corner]?.y ?? 0, 0);
    }
  });

  it('never turns an L round to pay for it', () => {
    // With B at 3.5 m nothing would be left of D, which stands on the same foot. So F grows.
    expect(lengths(typed(fruitBed, { B: 350 }))).toEqual([800, 350, 500, 90, 300, 440]);
    // D has no room to grow past the top, so the bottom goes down instead.
    expect(lengths(typed(fruitBed, { D: 400 }))).toEqual([800, 250, 500, 400, 300, 650]);
  });

  it('is shared by both arms when neither can give it all', () => {
    expect(lengths(typed(fruitBed, { A: 200 }))).toEqual([200, 250, 125, 90, 75, 340]);
    expect(bounds(typed(fruitBed, { A: 200 }) as Polygon)).toMatchObject({ x: 0, y: 0, w: 200 });
    expect(bounds(typed(fruitBed, { F: 100 }, 90) as Polygon)).toMatchObject({ y: 240, h: 100 });
  });

  it('is refused when that would leave nothing of another', () => {
    expect(typed(fruitBed, { A: 0 })).toBeNull();
  });

  it('comes to the L that was measured, whichever side is typed first', () => {
    // The same numbers on every run.
    let state = 7;
    const random = (from: number, to: number) => {
      state = (state * 16807) % 2147483647;
      return from + (state % (to - from + 1));
    };
    for (let i = 0; i < 400; i++) {
      const missing = { x: random(0, 1) ? 1 : -1, y: random(0, 1) ? 1 : -1 } as const;
      const turn = random(0, 1) ? 90 : 0;
      const start = withMissing(fruitBed, ellOf(fruitBed) as Ell, missing, turn);
      const turned = { ...start, rotationDeg: [0, 90, 30][random(0, 2)] ?? 0 };
      const seen = missingCorner(turned, ellOf(turned) as Ell, turn);
      // The two long sides are as long as the two opposite to each, so four numbers make an L.
      const long = lengths(turned)?.map((cm) => cm === 800 || cm === 340) ?? [];
      const wanted = long.map(() => random(10, 900));
      for (const [side, isLong] of long.entries()) {
        if (!isLong) continue;
        const [a, b] = [(side + 2) % 6, (side + 4) % 6];
        wanted[side] = (wanted[a] ?? 0) + (wanted[b] ?? 0);
      }
      const order = wanted.map((_, side) => side).sort(() => random(0, 1) - 0.5);
      const letters = order.map((side) => [String.fromCharCode(65 + side), wanted[side] as number]);
      const next = typed(turned, Object.fromEntries(letters), turn) as Polygon;
      expect(lengths(next)).toEqual(wanted);
      expect(missingCorner(next, ellOf(next) as Ell, turn)).toEqual(seen);
    }
  });
});

describe('corners', () => {
  it('are added in the middle of a side, which stays straight', () => {
    const more = withCornerAdded(odd, 0);
    expect(more?.points).toEqual([
      [0, 0],
      [150, 0],
      [300, 0],
      [240, 120],
      [0, 120],
    ]);
    expect(withCornerAdded(odd, 3)?.points.at(-1)).toEqual([0, 60]);
  });

  it('are not added where there is no room, or more than can be found again', () => {
    const tiny = polygon([
      [0, 0],
      [300, 0],
      [300, 15],
      [0, 15],
    ]);
    expect(withCornerAdded(tiny, 1)).toBeNull();
    let shape: Polygon | null = odd;
    for (let i = 0; i < 20 && shape; i++) {
      expect(shape.points.length).toBeLessThanOrEqual(MOST_CORNERS);
      shape = withCornerAdded(shape, i % shape.points.length);
    }
    expect(shape).toBeNull();
  });

  it('are taken away, down to three', () => {
    const less = withoutCorner(odd, 2) as Polygon;
    expect(less.points).toEqual([
      [0, 0],
      [300, 0],
      [0, 120],
    ]);
    expect(withoutCorner(less, 0)).toBeNull();
  });

  it('leave the others where they are on a bed that is turned', () => {
    const turned = { ...odd, rotationDeg: 40 };
    const before = outline(turned).toSpliced(1, 1);
    for (const [i, p] of outline(withoutCorner(turned, 1) as Polygon).entries()) {
      expect(Math.abs(p.x - (before[i]?.x ?? 0))).toBeLessThan(1);
      expect(Math.abs(p.y - (before[i]?.y ?? 0))).toBeLessThan(1);
    }
  });
});
