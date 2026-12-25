import { describe, expect, it } from 'vitest';
import { contains, type Vec } from '@/domain/geometry';
import type { Polygon, Shape } from '@/domain/types';
import type { MapTurn } from '@/map';
import { asForm, type Ell, ellOf, withMissing } from './form';
import { LETTER_PX, pictureOf } from './picture';

const size = { w: 320, h: 156 };
const bed: Shape = { type: 'rect', x: 180, y: 100, w: 120, h: 300 };
const picture = (shape: Shape, turn: MapTurn = 0) =>
  pictureOf(asForm(shape, 'own', turn) as Polygon, turn, size);
const inside = (corners: Vec[], p: Vec) =>
  contains({ type: 'polygon', points: corners.map(({ x, y }): [number, number] => [x, y]) }, p);

const missing = (shape: Shape, x: -1 | 1, y: -1 | 1): Polygon => {
  const ell = asForm(shape, 'ell', 0) as Polygon;
  return withMissing(ell, ellOf(ell) as Ell, { x, y }, 0);
};

/** How far apart the two letters are that stand closest to each other. */
const closest = (letters: Vec[]) =>
  Math.min(
    ...letters.flatMap((a, i) =>
      letters.slice(i + 1).map((b) => Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))),
    ),
  );

describe('the picture of an outline', () => {
  it('has every letter within it, and none over another', () => {
    const lying: Shape = { type: 'rect', x: 0, y: 0, w: 800, h: 120 };
    const shapes = [bed, lying, { ...bed, rotationDeg: 30 }].flatMap((shape) => [
      asForm(shape, 'own', 0),
      ...([-1, 1] as const).flatMap((x) => ([-1, 1] as const).map((y) => missing(shape, x, y))),
    ]);
    for (const shape of shapes) {
      const { letters } = picture(shape);
      const half = LETTER_PX / 2;
      expect(closest(letters)).toBeGreaterThanOrEqual(LETTER_PX);
      for (const { x, y } of letters) {
        expect(x).toBeGreaterThanOrEqual(half);
        expect(x).toBeLessThanOrEqual(size.w - half);
        expect(y).toBeGreaterThanOrEqual(half);
        expect(y).toBeLessThanOrEqual(size.h - half);
      }
    }
  });

  it('finds a place for the letters of a small notch, whichever corner it is in', () => {
    const box = { type: 'rect', x: 0, y: 0, w: 800, h: 340 } as const;
    for (const cut of [
      { w: 80, h: 34 },
      { w: 500, h: 90 },
      { w: 80, h: 300 },
    ]) {
      for (const x of [-1, 1] as const) {
        for (const y of [-1, 1] as const) {
          const ell = asForm(box, 'ell', 0) as Polygon;
          const shape = withMissing(ell, { ...(ellOf(ell) as Ell), cut }, { x, y }, 0);
          expect(closest(picture(shape).letters)).toBeGreaterThanOrEqual(LETTER_PX);
        }
      }
    }
  });

  it('has the letters of the outer sides beside it', () => {
    const { corners, letters } = picture(missing(bed, 1, 1));
    // A across the top, B down the right, E along the foot and F up the left.
    for (const side of [0, 1, 4, 5]) expect(inside(corners, letters[side] as Vec)).toBe(false);
    expect(letters[0]?.y).toBeLessThan(corners[0]?.y ?? 0);
    expect(letters[1]?.x).toBeGreaterThan(corners[1]?.x ?? 0);
  });

  it('is as wide against its height as the shape, unless that is very thin', () => {
    const square: Shape = { type: 'rect', x: 0, y: 0, w: 200, h: 150 };
    const [a, , c] = picture(square).corners as [Vec, Vec, Vec];
    expect((c.x - a.x) / (c.y - a.y)).toBeCloseTo(200 / 150);
    const [p, , q] = picture(bed).corners as [Vec, Vec, Vec];
    expect((q.x - p.x) / (q.y - p.y)).toBeGreaterThan(120 / 300);
  });
});
