import { describe, expect, it } from 'vitest';
import { bounds, pivot } from '@/domain/geometry';
import type { Circle, Rect } from '@/domain/types';
import { copiesOf, type Grid, roomFor } from './grid';
import type { Ground } from './place';

const plot = { w: 1500, h: 800 };
const ground: Ground = { plot, footing: 'solid', taken: [] };
const bed = (x: number, y: number): Rect => ({ type: 'rect', x, y, w: 300, h: 120 });
const grid: Grid = { across: 3, down: 2, gapAcross: 40, gapDown: 60 };

describe('a grid of copies', () => {
  it('runs to the right and then down, row by row', () => {
    expect(copiesOf(bed(0, 370), grid, ground, 0)).toEqual([
      bed(340, 370),
      bed(680, 370),
      bed(0, 550),
      bed(340, 550),
      bed(680, 550),
    ]);
  });

  it('runs the other way when they only fit there', () => {
    const copies = copiesOf(bed(1200, 680), { ...grid, across: 2 }, ground, 0);
    expect(copies).toEqual([bed(860, 680), bed(1200, 500), bed(860, 500)]);
    // Two fit below this one, and three above it.
    const column = (down: number) => copiesOf(bed(0, 370), { ...grid, across: 1, down }, ground, 0);
    expect(column(2)).toEqual([bed(0, 550)]);
    expect(column(3)).toEqual([bed(0, 190), bed(0, 10)]);
  });

  it('means across and down as they are seen on a map that is turned', () => {
    // A quarter clockwise: what is seen to the right is higher up on the plot.
    const copies = copiesOf(bed(100, 600), { ...grid, across: 3, down: 1 }, ground, 90);
    expect(copies).toEqual([bed(100, 440), bed(100, 280)]);
  });

  it('follows the sides of a bed that is turned', () => {
    const turned = { ...bed(100, 100), rotationDeg: 30 };
    const [next] = copiesOf(turned, { ...grid, across: 2, down: 1 }, ground, 0);
    const [from, to] = [pivot(turned), pivot(next ?? turned)];
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeCloseTo(340, 0);
    expect((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI).toBeCloseTo(30, 0);
    expect(next).toMatchObject({ w: 300, h: 120, rotationDeg: 30 });
  });

  it('knows how many there is room for', () => {
    expect(roomFor(bed(0, 370), grid, ground, 0)).toEqual({ across: 4, down: 3 });
    expect(roomFor(bed(0, 370), { ...grid, gapAcross: 120 }, ground, 0).across).toBe(3);
    const most = { ...grid, across: 4, down: 3 };
    for (const copy of copiesOf(bed(0, 370), most, ground, 0)) {
      const { x, y, w, h } = bounds(copy);
      expect(Math.min(x, y, plot.w - x - w, plot.h - y - h)).toBeGreaterThanOrEqual(0);
    }
  });

  it('hangs over an edge as far as the thing itself does, and no further', () => {
    expect(roomFor(bed(-2, 100), grid, ground, 0)).toEqual({ across: 4, down: 4 });
    expect(roomFor(bed(100, 702), grid, ground, 0)).toEqual({ across: 4, down: 4 });
  });

  it('leaves out what would be off the plot, as the rows of a turned bed run aslant', () => {
    const size = { ...grid, across: 3, down: 3 };
    let left = 0;
    for (let x = 0; x <= 1200; x += 100) {
      for (let y = 80; y <= 600; y += 40) {
        const copies = copiesOf({ ...bed(x, y), rotationDeg: 30 }, size, ground, 0);
        const over = copies.filter((copy) => {
          const middle = pivot(copy);
          return middle.x < 0 || middle.y < 0 || middle.x > plot.w || middle.y > plot.h;
        });
        expect(over).toEqual([]);
        left += copies.length;
      }
    }
    expect(left).toBeGreaterThan(200);
  });

  it('has a tree on the plot when its trunk is', () => {
    const tree: Circle = { type: 'circle', cx: 120, cy: 125, r: 200 };
    const orchard: Ground = { ...ground, footing: 'tree' };
    // 440 from trunk to trunk one way, and 460 the other.
    expect(roomFor(tree, grid, orchard, 0)).toEqual({ across: 4, down: 2 });
    expect(roomFor(tree, grid, ground, 0).across).toBeLessThan(4);
  });
});
