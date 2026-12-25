import { describe, expect, it } from 'vitest';
import type { Rect } from '@/domain/types';
import { cornerOf, corners, gripAt, limitsOf, moved, pulled, spaceOf, withFigure } from './space';

const bed = { shape: { type: 'rect', x: 40, y: 60, w: 300, h: 120 } } as const;
const rect = (x: number, y: number, w: number, h: number): Rect => ({ type: 'rect', x, y, w, h });
/** An L: its lower right quarter is missing. */
const odd = {
  shape: {
    type: 'polygon' as const,
    points: [
      [0, 0],
      [300, 0],
      [300, 60],
      [150, 60],
      [150, 120],
      [0, 120],
    ] as [number, number][],
  },
};

describe('the space for a crop', () => {
  it('begins with what the crop has so far', () => {
    const sowing = (region?: Rect) => ({ region }) as never;
    const of = (...regions: (Rect | undefined)[]) =>
      spaceOf({ sowings: regions.map(sowing), room: null }, bed);
    expect(of(undefined)).toEqual(rect(0, 0, 300, 120));
    expect(of(rect(0, 0, 75, 120), rect(75, 0, 75, 120))).toEqual(rect(0, 0, 150, 120));
    expect(spaceOf({ sowings: [sowing()], room: rect(150, 0, 150, 120) }, bed)).toEqual(
      rect(150, 0, 150, 120),
    );
  });

  it('is pulled by a corner in steps, and no further than the bed goes', () => {
    const half = rect(0, 0, 150, 120);
    expect(pulled(half, 'se', { x: 203, y: 91 }, bed)).toEqual(rect(0, 0, 205, 90));
    expect(pulled(half, 'se', { x: 900, y: 900 }, bed)).toEqual(rect(0, 0, 300, 120));
    expect(pulled(half, 'nw', { x: 52, y: -40 }, bed)).toEqual(rect(50, 0, 100, 120));
    // It never turns inside out.
    expect(pulled(half, 'nw', { x: 280, y: 0 }, bed)).toEqual(rect(140, 0, 10, 120));
  });

  it('is moved without changing its size', () => {
    const part = rect(0, 0, 100, 60);
    expect(moved(part, { x: 52, y: 500 }, bed)).toEqual(rect(50, 60, 100, 60));
    expect(moved(part, { x: -10, y: 0 }, bed)).toEqual(part);
  });

  it('is given in figures, to the centimetre', () => {
    const part = rect(200, 0, 50, 60);
    expect(limitsOf(part, bed)).toEqual({ x: [0, 250], y: [0, 60], w: [10, 100], h: [10, 120] });
    expect(withFigure(part, 'w', 73, bed)).toEqual(rect(200, 0, 73, 60));
    expect(withFigure(part, 'w', 500, bed)).toEqual(rect(200, 0, 100, 60));
  });

  it('stays inside a bed with a corner missing', () => {
    const part = rect(0, 0, 140, 60);
    expect(pulled(part, 'se', { x: 150, y: 120 }, odd)).toEqual(rect(0, 0, 150, 120));
    expect(pulled(part, 'se', { x: 300, y: 120 }, odd)).toBeNull();
    expect(pulled(part, 'se', { x: 155, y: 120 }, odd)).toBeNull();
    expect(moved(part, { x: 160, y: 60 }, odd)).toBeNull();
    expect(withFigure(rect(150, 0, 100, 60), 'h', 120, odd)).toEqual(rect(150, 0, 100, 60));
  });

  it('stays inside a round bed, corners and all', () => {
    const round = { shape: { type: 'circle', cx: 100, cy: 100, r: 100 } } as const;
    const start = spaceOf({ sowings: [{ region: undefined }], room: null }, round);
    let space = start;
    for (let i = 0; i < 20; i++) {
      space = withFigure(space, 'w', space.w + 5, round);
      space = withFigure(space, 'h', space.h + 5, round);
    }
    for (const corner of corners) {
      const { x, y } = cornerOf(space, corner);
      expect(Math.hypot(x - 100, y - 100)).toBeLessThan(102);
    }
    // It is not stuck at the size that it begins with.
    expect(withFigure(start, 'w', start.w - 5, round).w).toBe(start.w - 5);
  });

  it('begins in the bed when there are sowings in both arms of an L', () => {
    const points: [number, number][] = [
      [0, 0],
      [40, 0],
      [40, 260],
      [300, 260],
      [300, 300],
      [0, 300],
    ];
    const narrow = { shape: { type: 'polygon' as const, points } };
    const sowings = [{ region: rect(0, 0, 40, 100) }, { region: rect(200, 260, 100, 40) }];
    const space = spaceOf({ sowings, room: null }, narrow);
    expect(Math.min(space.w, space.h)).toBe(40);
    expect(space.x + space.w <= 40 || space.y >= 260).toBe(true);
  });

  it('is taken hold of at the nearest corner, or inside', () => {
    const part = rect(100, 0, 100, 100);
    expect(gripAt(part, { x: 110, y: 95 }, 20)).toBe('sw');
    expect(gripAt(part, { x: 150, y: 50 }, 20)).toBe('move');
    expect(gripAt(part, { x: 20, y: 50 }, 20)).toBeNull();
  });
});
