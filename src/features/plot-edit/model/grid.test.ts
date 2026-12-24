import { describe, expect, it } from 'vitest';
import { bounds, pivot } from '@/domain/geometry';
import type { Rect } from '@/domain/types';
import { copiesOf, type Grid, roomFor } from './grid';

const plot = { w: 1500, h: 800 };
const bed = (x: number, y: number): Rect => ({ type: 'rect', x, y, w: 300, h: 120 });
const grid: Grid = { across: 3, down: 2, gapAcross: 40, gapDown: 60 };

describe('a grid of copies', () => {
  it('runs to the right and then down, row by row', () => {
    expect(copiesOf(bed(0, 370), grid, plot, 0)).toEqual([
      bed(340, 370),
      bed(680, 370),
      bed(0, 550),
      bed(340, 550),
      bed(680, 550),
    ]);
  });

  it('runs the other way when they only fit there', () => {
    const copies = copiesOf(bed(1200, 680), { ...grid, across: 2 }, plot, 0);
    expect(copies).toEqual([bed(860, 680), bed(1200, 500), bed(860, 500)]);
    // Two fit below this one, and three above it.
    const column = (down: number) => copiesOf(bed(0, 370), { ...grid, across: 1, down }, plot, 0);
    expect(column(2)).toEqual([bed(0, 550)]);
    expect(column(3)).toEqual([bed(0, 190), bed(0, 10)]);
  });

  it('means across and down as they are seen on a map that is turned', () => {
    // A quarter clockwise: what is seen to the right is higher up on the plot.
    const copies = copiesOf(bed(100, 600), { ...grid, across: 3, down: 1 }, plot, 90);
    expect(copies).toEqual([bed(100, 440), bed(100, 280)]);
  });

  it('follows the sides of a bed that is turned', () => {
    const turned = { ...bed(100, 100), rotationDeg: 30 };
    const [next] = copiesOf(turned, { ...grid, across: 2, down: 1 }, plot, 0);
    const [from, to] = [pivot(turned), pivot(next ?? turned)];
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeCloseTo(340, 0);
    expect((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI).toBeCloseTo(30, 0);
    expect(next).toMatchObject({ w: 300, h: 120, rotationDeg: 30 });
  });

  it('knows how many there is room for', () => {
    expect(roomFor(bed(0, 370), grid, plot, 0)).toEqual({ across: 4, down: 3 });
    expect(roomFor(bed(0, 370), { ...grid, gapAcross: 120 }, plot, 0).across).toBe(3);
    const most = { ...grid, across: 4, down: 3 };
    for (const copy of copiesOf(bed(0, 370), most, plot, 0)) {
      const { x, y, w, h } = bounds(copy);
      expect(Math.min(x, y, plot.w - x - w, plot.h - y - h)).toBeGreaterThanOrEqual(0);
    }
  });
});
