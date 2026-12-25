import { describe, expect, it } from 'vitest';
import { bounds, pivot } from '@/domain/geometry';
import type { Circle, Polygon, Rect, Shape } from '@/domain/types';
import { type Ground, placedBeside, placedNear } from './place';

const plot = { w: 1500, h: 800 };
const bed = (x: number, y: number, w = 300, h = 120): Rect => ({ type: 'rect', x, y, w, h });
const ground = (...taken: Shape[]): Ground => ({ plot, footing: 'solid', taken });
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

  it('has room in the corner of an L, and beside a bed that is turned', () => {
    const ell: Polygon = {
      type: 'polygon',
      points: [
        [0, 0],
        [1000, 0],
        [1000, 200],
        [200, 200],
        [200, 800],
        [0, 800],
      ],
    };
    expect(placedNear(fresh, { x: 600, y: 400 }, ground(ell))).toEqual(bed(450, 340));
    const slanted = ground({ ...bed(550, 340), rotationDeg: 45 });
    // Inside the box round that bed, but 53 away from the bed itself.
    expect(placedNear(bed(-20, -20, 40, 40), { x: 800, y: 300 }, slanted)).toEqual(
      bed(780, 280, 40, 40),
    );
  });

  it('lies on top of the others when the plot is full, but never off it', () => {
    const full = ground(bed(0, 0, 1500, 800));
    expect(placedNear(fresh, { x: 700, y: 400 }, full)).toEqual(bed(550, 340));
    expect(placedNear(fresh, { x: -900, y: 400 }, full)).toEqual(bed(0, 340));
    expect(placedNear(fresh, { x: 9000, y: 9000 }, ground())).toEqual(bed(1200, 680));
    // Larger than the plot itself.
    expect(placedNear(bed(0, 0, 2000, 90), { x: 700, y: 95 }, ground())).toEqual(
      bed(0, 50, 2000, 90),
    );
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
    // Rather below with a path all round than squeezed in on the right.
    const tight = ground(bed(100, 100), bed(740, 100));
    expect(placedBeside(bed(100, 100), tight, 0)).toEqual(bed(100, 260));
    const atTheEdge = bed(1200, 680);
    expect(placedBeside(atTheEdge, ground(atTheEdge), 0)).toEqual(bed(860, 680));
  });

  it('goes to the nearest place when all sides are taken', () => {
    const others = [bed(440, 100), bed(100, 260), bed(0, 100, 60, 120), bed(100, 0, 300, 60)];
    const there = placedBeside(bed(100, 100), ground(bed(100, 100), ...others), 0);
    expect(placedNear(there, pivot(there), ground(bed(100, 100), ...others))).toEqual(there);
  });

  it('lies partly over the first when the plot is full, so that both can be seen', () => {
    const full = ground(bed(0, 0, 1500, 800));
    expect(placedBeside(bed(100, 100), full, 0)).toEqual(bed(140, 140));
    expect(placedBeside(bed(1200, 680), full, 0)).toEqual(bed(1160, 640));
    // Seen a quarter turn clockwise, to the right and down is up and to the right on the plot.
    expect(placedBeside(bed(100, 100), full, 90)).toEqual(bed(140, 60));
    // As long as the plot is wide, so that aslant is no way for it.
    expect(placedBeside(bed(0, 0, 1500, 90), full, 0)).toEqual(bed(0, 40, 1500, 90));
    // As large as the plot itself. Exactly on the first, nobody would find it.
    expect(placedBeside(bed(0, 0, 1500, 800), full, 0)).toEqual(bed(40, 40, 1500, 800));
  });
});

describe('a tree', () => {
  const tree = (cx: number, cy: number, r = 150): Circle => ({ type: 'circle', cx, cy, r });
  const among = (...taken: Shape[]): Ground => ({ plot, footing: 'tree', taken });

  it('has its trunk clear of the other trunks, and no more than that', () => {
    const at = { x: 700, y: 400 };
    expect(placedNear(tree(0, 0), at, among(tree(760, 400, 200)))).toEqual(tree(700, 400));
    const { x, y } = pivot(placedNear(tree(0, 0), at, among(tree(700, 400, 90))));
    expect(Math.hypot(x - 700, y - 400)).toBe(60);
  });

  it('that reaches over the edge of the plot can still be copied', () => {
    const corner = tree(120, 125, 200);
    expect(placedBeside(corner, among(corner), 0)).toEqual(tree(560, 125, 200));
  });

  it('is rather copied to where all of it is on the plot', () => {
    const nearTheCorner = tree(1100, 600);
    expect(placedBeside(nearTheCorner, among(nearTheCorner), 0)).toEqual(tree(760, 600));
  });

  it('gets no copy where another one stands', () => {
    const [first, second] = [tree(400, 150), tree(740, 150)];
    expect(placedBeside(first, among(first, second), 0)).toEqual(tree(400, 490));
  });
});

describe('a path', () => {
  const among = (...taken: Shape[]): Ground => ({ plot, footing: 'ground', taken });

  it('may cross another, but does not lie exactly on it', () => {
    const [here, crossing] = [bed(550, 370, 300, 60), bed(560, 100, 60, 700)];
    const at = { x: 700, y: 400 };
    expect(placedNear(bed(-150, -30, 300, 60), at, among(crossing))).toEqual(here);
    expect(placedNear(bed(-150, -30, 300, 60), at, among(here))).not.toEqual(here);
  });

  it('that is as large as the plot has its copy where both can be seen', () => {
    const all = bed(0, 0, 1500, 800);
    expect(placedBeside(all, among(all), 0)).toEqual(bed(40, 40, 1500, 800));
  });

  it('stays on the plot with all of it', () => {
    const atTheEdge = bed(900, 100, 300, 60);
    expect(placedBeside(atTheEdge, among(atTheEdge), 0)).toEqual(bed(900, 200, 300, 60));
  });
});
