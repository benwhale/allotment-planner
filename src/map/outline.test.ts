import { describe, expect, it } from 'vitest';
import { area, bounds, contains, distanceToShape, outline } from '../domain/geometry';
import type { Shape } from '../domain/types';
import { cornersOf, grow, leanOf, shapePath, softPath } from './outline';

const rect = { type: 'rect', x: 0, y: 0, w: 20, h: 10 } as const;
const lShape: Shape = {
  type: 'polygon',
  points: [
    [0, 0],
    [800, 0],
    [800, 250],
    [300, 250],
    [300, 340],
    [0, 340],
  ],
};

describe('shapePath', () => {
  it('draws straight corners plainly and rounds them when asked', () => {
    expect(shapePath(rect)).toBe('M0 0L20 0L20 10L0 10Z');
    // A corner never takes more than half of a side.
    expect(shapePath(rect, 50)).toBe(
      'M0 5Q0 0 10 0L10 0Q20 0 20 5L20 5Q20 10 10 10L10 10Q0 10 0 5Z',
    );
  });

  it('turns about the middle', () => {
    expect(shapePath({ ...rect, rotationDeg: 90 })).toBe('M15 -5L15 15L5 15L5 -5Z');
  });
});

describe('softPath', () => {
  const pointsOf = (d: string) => {
    const numbers = (d.match(/-?[\d.]+/g) ?? []).map(Number);
    return numbers.flatMap((x, i) => (i % 2 === 0 ? [{ x, y: numbers[i + 1] as number }] : []));
  };

  it('stays in a thin band along the edge of the shape', () => {
    const bed: Shape = { type: 'rect', x: 100, y: 50, w: 300, h: 120, rotationDeg: 30 };
    const round: Shape = { type: 'circle', cx: 300, cy: 200, r: 75 };
    for (const shape of [bed, round]) {
      for (const p of pointsOf(softPath(shape))) {
        expect(contains(grow(shape, 0.1), p)).toBe(true);
        // Only a corner is cut off by more than a bump.
        expect(contains(grow(shape, -10), p)).toBe(false);
      }
    }
    // It rounds the inner corner of an L as well, by a few centimetres.
    for (const p of pointsOf(softPath(lShape))) expect(contains(grow(lShape, 6), p)).toBe(true);
  });

  it('is the same each time, and has no straight line along a bed', () => {
    expect(softPath(lShape)).toBe(softPath(lShape));
    expect(softPath(lShape)).toMatch(/^M[^L]*Z$/);
  });
});

describe('grow', () => {
  it('moves every edge by the same distance, outwards or inwards', () => {
    expect(grow(rect, 3)).toEqual({ type: 'rect', x: -3, y: -3, w: 26, h: 16 });
    expect(grow({ type: 'circle', cx: 5, cy: 5, r: 10 }, -4)).toMatchObject({ r: 6 });
    // Around the notch of an L as well, whichever way round its corners are listed.
    const backwards: Shape = { type: 'polygon', points: [...lShape.points].reverse() };
    for (const shape of [lShape, backwards]) {
      const outside = bounds(grow(shape, 10));
      expect([outside.x, outside.y, outside.w, outside.h].map(Math.round)).toEqual([
        -10, -10, 820, 360,
      ]);
      const inside = grow(shape, -10);
      expect(area(inside)).toBeLessThan(area(shape));
      for (const p of outline(inside)) {
        expect(contains(shape, p)).toBe(true);
        const toEdge = Math.min(
          ...outline(shape).map((a, i, ring) => {
            const b = ring[(i + 1) % ring.length] ?? a;
            const segment: Shape = {
              type: 'polygon',
              points: [
                [a.x, a.y],
                [b.x, b.y],
                [b.x, b.y],
              ],
            };
            return distanceToShape(segment, p);
          }),
        );
        // Further only inside the notch, where the corner is the nearest thing.
        expect(toEdge).toBeGreaterThan(9.99);
        expect(toEdge).toBeLessThan(14.2);
      }
    }
  });

  it('keeps a turned shape turned', () => {
    const turned = grow({ ...rect, rotationDeg: 30 }, 5);
    expect(turned).toMatchObject({ rotationDeg: 30, w: 30, h: 20 });
    const polygon = grow({ ...lShape, rotationDeg: 30 }, 5);
    for (const p of outline({ ...lShape, rotationDeg: 30 })) {
      expect(contains(polygon, p)).toBe(true);
    }
  });

  it('never turns a narrow shape inside out', () => {
    expect(grow(rect, -20)).toMatchObject({ w: 20 - 20 / 3, h: 10 - 20 / 3 });
    expect(grow({ type: 'circle', cx: 0, cy: 0, r: 9 }, -20)).toMatchObject({ r: 3 });
  });

  it('does not let a sharp corner shoot out', () => {
    const spike: Shape = {
      type: 'polygon',
      points: [
        [0, 0],
        [400, 5],
        [0, 10],
      ],
    };
    expect(bounds(grow(spike, 10)).w).toBeLessThan(400 + 10 * 4);
  });
});

describe('cornersOf and leanOf', () => {
  it('tell the corners on the plot, and none for a circle', () => {
    expect(cornersOf(rect)).toHaveLength(4);
    expect(cornersOf(lShape)).toHaveLength(6);
    expect(cornersOf({ type: 'circle', cx: 0, cy: 0, r: 5 })).toEqual([]);
  });

  it('take the nearest quarter turn as level', () => {
    const lean = (rotationDeg: number) => leanOf({ ...rect, rotationDeg });
    expect(lean(20)).toEqual({ leanDeg: 20, isSideways: false });
    expect(lean(80)).toEqual({ leanDeg: -10, isSideways: true });
    expect(lean(180)).toEqual({ leanDeg: 0, isSideways: false });
    expect(lean(-90)).toEqual({ leanDeg: 0, isSideways: true });
  });
});
