import { describe, expect, it } from 'vitest';
import { bounds, outline, type Vec } from '@/domain/geometry';
import type { Polygon, Rect, Shape } from '@/domain/types';
import { type Dragged, dragged } from './drag';
import type { Grip } from './handles';
import type { Around, Neighbour } from './snapping';

const plot = { w: 1500, h: 800 };
const none: Around = { neighbours: [], plot, turn: 0, reach: 15, step: 10 };
const bed: Rect = { type: 'rect', x: 100, y: 200, w: 300, h: 120 };
const neighbour = (name: string, shape: Rect): Neighbour => ({
  name,
  box: bounds(shape),
  lines: 'all',
  isSolid: true,
  like: { size: { w: shape.w, h: shape.h }, deg: shape.rotationDeg ?? 0 },
});
const near = (...others: [string, Rect][]): Around => ({
  ...none,
  neighbours: others.map(([name, shape]) => neighbour(name, shape)),
});
const pull = (x: number, y: number, from: Vec = { x: 0, y: 0 }) => ({
  from,
  to: { x: from.x + x, y: from.y + y },
});
const side = (x: -1 | 0 | 1, y: -1 | 0 | 1): Grip => ({
  type: 'size',
  sides: { x, y },
  at: { x: 0, y: 0 },
});
const at = { x: 0, y: 0 };
const ok = (result: Dragged | null): Dragged => {
  expect(result).not.toBeNull();
  return result as Dragged;
};

describe('dragging the whole of it', () => {
  it('moves it and lines it up', () => {
    const { shape, lines } = ok(
      dragged({ type: 'move' }, bed, pull(204, 7), near(['Bed 2', { ...bed, x: 300, y: 380 }])),
    );
    expect(shape).toEqual({ ...bed, x: 300 });
    expect(lines.map((l) => l.at)).toEqual([300, 600]);
  });

  it('keeps its middle on the plot, and then shows no lines', () => {
    const inARow = near(['Bed 2', { ...bed, x: 260 }], ['Bed 3', { ...bed, x: 680 }]);
    const pulled = (x: number) => ok(dragged({ type: 'move' }, bed, pull(x, 0), inARow));
    expect(pulled(-240)).toMatchObject({ shape: { x: -140 }, gaps: [] });
    expect(pulled(-240).lines).toHaveLength(2);
    // 10 cm further it would be as far from Bed 2 as that is from Bed 3, but the plot ends here.
    expect(pulled(-260)).toMatchObject({ shape: { x: -150 }, lines: [], gaps: [] });
  });

  it('puts the trunk of a tree on the grid, and not the edge of its leaves', () => {
    const tree = { type: 'circle', cx: 505, cy: 300, r: 142 } as const;
    const { shape } = ok(dragged({ type: 'move' }, tree, pull(23, 0), none, { lines: 'middle' }));
    expect(shape).toEqual({ ...tree, cx: 530 });
  });
});

describe('dragging a side or a corner', () => {
  it('changes the size in steps of the grid', () => {
    expect(ok(dragged(side(1, 0), bed, pull(47, 90), none)).shape).toEqual({ ...bed, w: 350 });
    expect(ok(dragged(side(-1, -1), bed, pull(-42, -33), none)).shape).toEqual({
      ...bed,
      x: 60,
      y: 170,
      w: 340,
      h: 150,
    });
  });

  it('stays the same until it has really moved', () => {
    const odd = { ...bed, w: 293 };
    expect(ok(dragged(side(1, 0), odd, pull(9, 0), none)).shape).toEqual(odd);
    expect(ok(dragged(side(1, 0), odd, pull(19, 0), none)).shape).toEqual({ ...odd, w: 310 });
  });

  it('follows the finger on a turned bed', () => {
    const turned = { ...bed, rotationDeg: 90 };
    // Its own right side faces down.
    const { shape } = ok(dragged(side(1, 0), turned, pull(0, 60), none));
    expect(shape).toMatchObject({ w: 360, h: 120 });
    expect(bounds(shape).y).toBeCloseTo(bounds(turned).y);
    const slanted = { ...bed, rotationDeg: 30 };
    const along = { x: Math.cos(Math.PI / 6) * 60, y: Math.sin(Math.PI / 6) * 60 };
    expect(ok(dragged(side(1, 0), slanted, pull(along.x, along.y), none)).shape).toMatchObject({
      w: 360,
      h: 120,
    });
  });

  it('puts a side in line with a neighbour, and shows it', () => {
    const others = near(['Bed 2', { ...bed, x: 60, y: 380, w: 388, h: 90 }]);
    const { shape, lines, same } = ok(dragged(side(1, 0), bed, pull(41, 0), others));
    expect(shape).toEqual({ ...bed, w: 348 });
    expect(lines).toEqual([{ axis: 'x', at: 448, from: 200, to: 470 }]);
    expect(same).toBeNull();
    const back = ok(dragged(side(-1, 0), bed, pull(-34, 0), others));
    expect(back.shape).toEqual({ ...bed, x: 60, w: 340 });
  });

  it('puts the side of a turned bed in line as well', () => {
    const turned = { ...bed, rotationDeg: 90 }; // 190 to 310 across, 110 to 410 down
    const others = near(['Bed 2', { ...bed, x: 400, y: 100, w: 90, h: 366 }]);
    const { shape, lines } = ok(dragged(side(1, 0), turned, pull(0, 50), others));
    expect(bounds(shape).y + bounds(shape).h).toBeCloseTo(466);
    expect(lines).toMatchObject([{ axis: 'y', at: 466 }]);
  });

  it('takes the size of a neighbour, and says whose', () => {
    const others = near(['Bed 2', { ...bed, x: 510, y: 337, w: 356, h: 120 }]);
    const { shape, same } = ok(dragged(side(1, 0), bed, pull(52, 0), others));
    expect(shape).toEqual({ ...bed, w: 356 });
    expect(same).toBe('Bed 2');
    // Lying the other way round it is still the same size.
    const upright = near(['Bed 2', { ...bed, x: 510, y: 337, w: 120, h: 356 }]);
    expect(ok(dragged(side(1, 0), bed, pull(52, 0), upright)).same).toBe('Bed 2');
    // Only one of the two sizes that changed is the same.
    expect(ok(dragged(side(1, 1), bed, pull(52, 60), others)).same).toBeNull();
    expect(ok(dragged(side(1, 0), bed, pull(4, 0), others)).same).toBeNull();
  });

  it('resizes a circle about its middle', () => {
    const tree: Shape = { type: 'circle', cx: 500, cy: 300, r: 150 };
    expect(ok(dragged(side(1, 0), tree, pull(24, 90), none)).shape).toEqual({ ...tree, r: 175 });
    expect(ok(dragged(side(0, -1), tree, pull(90, -49), none)).shape).toEqual({ ...tree, r: 200 });
  });
});

describe('dragging the turn handle', () => {
  const turn: Grip = { type: 'turn', at, from: at };
  /** From straight above its middle, by some degrees. */
  const swing = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const middle = { x: 250, y: 260 };
    return {
      from: { x: middle.x, y: middle.y - 100 },
      to: { x: middle.x + Math.sin(rad) * 180, y: middle.y - Math.cos(rad) * 180 },
    };
  };

  it('turns it about its middle', () => {
    expect(ok(dragged(turn, bed, swing(43), none)).shape).toEqual({ ...bed, rotationDeg: 45 });
    expect(ok(dragged(turn, bed, swing(-88), none)).shape).toEqual({ ...bed, rotationDeg: 270 });
    expect(ok(dragged(turn, bed, swing(3), none)).shape).toEqual(bed);
  });

  it('takes the angle of a neighbour, and says whose', () => {
    const others = near(['Bed 2', { ...bed, x: 600, rotationDeg: 22 }]);
    const { shape, same } = ok(dragged(turn, bed, swing(24), others));
    expect(shape).toEqual({ ...bed, rotationDeg: 22 });
    expect(same).toBe('Bed 2');
    // Most beds stand straight, so that says nothing.
    const straight = near(['Bed 2', { ...bed, x: 600, rotationDeg: 90 }]);
    expect(ok(dragged(turn, bed, swing(91), straight)).same).toBeNull();
  });
});

describe('dragging a polygon', () => {
  const ell: Polygon = {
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
  const edge = (i: number): Grip => ({ type: 'edge', edge: i, at });
  const corner = (i: number): Grip => ({ type: 'corner', corner: i, at });
  const points = (d: Dragged | null) => (ok(d).shape as Polygon).points;

  it('moves a side straight out, in line with a neighbour or on the grid', () => {
    expect(points(dragged(edge(1), ell, pull(43, 90), none))[1]).toEqual([840, 0]);
    const others = near(['Bed 1', { ...bed, x: 400, y: 380, w: 457 }]);
    const { shape, lines } = ok(dragged(edge(1), ell, pull(50, 0), others));
    expect((shape as Polygon).points[1]).toEqual([857, 0]);
    expect(lines).toEqual([{ axis: 'x', at: 857, from: 0, to: 500 }]);
  });

  it('moves the side of a turned one along with the finger', () => {
    const turned = { ...ell, rotationDeg: 45 };
    const by = Math.SQRT1_2 * 60;
    const after = ok(dragged(edge(1), turned, pull(by, by), none)).shape;
    const [a, b] = [outline(after)[1] as Vec, outline(turned)[1] as Vec];
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(60, 0);
  });

  it('moves a corner, and makes it square with the others', () => {
    const slanted: Polygon = {
      type: 'polygon',
      points: [
        [0, 0],
        [400, 0],
        [430, 300],
        [0, 310],
      ],
    };
    // 6 cm short of being below the corner above it, and 4 cm short of the one beside it.
    const { shape } = ok(dragged(corner(2), slanted, pull(-24, 6), none));
    expect((shape as Polygon).points[2]).toEqual([400, 310]);
  });

  it('stops when it would fold over itself', () => {
    expect(dragged(edge(3), ell, pull(-420, 0), none)).toBeNull();
    expect(dragged(corner(0), ell, pull(900, 0), none)).toBeNull();
  });
});
