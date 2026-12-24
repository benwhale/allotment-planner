import { describe, expect, it } from 'vitest';
import { bounds, pivot } from '@/domain/geometry';
import type { Circle, Rect } from '@/domain/types';
import { type Ground, placedBeside, placedNear } from './place';

const plot = { w: 1500, h: 800 };
const bed = (x: number, y: number, w = 300, h = 120): Rect => ({ type: 'rect', x, y, w, h });
const ground = (...taken: Rect[]): Ground => ({ plot, taken: taken.map(bounds) });
const fresh = bed(-150, -60);

describe('something new', () => {
  it('lands where the user is looking, on the grid', () => {
    expect(placedNear(fresh, { x: 703, y: 398 }, ground())).toEqual(bed(550, 340));
    const butt: Circle = { type: 'circle', cx: 0, cy: 0, r: 29 };
    expect(bounds(placedNear(butt, { x: 200, y: 200 }, ground()))).toMatchObject({
      x: 170,
      y: 170,
    });
  });

  it('goes to the nearest free place, with a path round it', () => {
    const there = placedNear(fresh, { x: 700, y: 400 }, ground(bed(550, 340)));
    expect(there).toEqual(bed(550, 180)); // 40 between them
  });

  it('squeezes in where there is no room for a path', () => {
    // A strip 140 deep along the bottom is all that is free.
    const there = placedNear(fresh, { x: 700, y: 400 }, ground(bed(0, 0, 1500, 660)));
    expect(there).toEqual(bed(550, 660));
  });

  it('lies on top of the others when the plot is full, but never off it', () => {
    const full = ground(bed(0, 0, 1500, 800));
    expect(placedNear(fresh, { x: 700, y: 400 }, full)).toEqual(bed(550, 340));
    expect(pivot(placedNear(fresh, { x: -900, y: 400 }, full))).toEqual({ x: 0, y: 400 });
  });
});

describe('a copy', () => {
  it('comes to stand to the right of it, a path away', () => {
    expect(placedBeside(bed(100, 100), ground(bed(100, 100)), 0)).toEqual(bed(440, 100));
  });

  it('means the right as it is seen on a map that is turned', () => {
    // Turned a quarter clockwise, the top of the plot is on the right.
    expect(placedBeside(bed(100, 400), ground(bed(100, 400)), 90)).toEqual(bed(100, 240));
  });

  it('goes to another side when that one is taken or off the plot', () => {
    const taken = ground(bed(100, 100), bed(440, 100));
    expect(placedBeside(bed(100, 100), taken, 0)).toEqual(bed(100, 260));
    const atTheEdge = bed(1200, 680);
    expect(placedBeside(atTheEdge, ground(atTheEdge), 0)).toEqual(bed(860, 680));
  });

  it('goes to the nearest place when all sides are taken', () => {
    const others = [bed(440, 100), bed(100, 260), bed(0, 100, 60, 120), bed(100, 0, 300, 60)];
    const there = placedBeside(bed(100, 100), ground(bed(100, 100), ...others), 0);
    expect(placedNear(there, pivot(there), ground(bed(100, 100), ...others))).toEqual(there);
  });
});
