import { describe, expect, it } from 'vitest';
import type { Bounds } from '@/domain/geometry';
import {
  type Around,
  linesAt,
  type Neighbour,
  nearby,
  snapMove,
  snapTo,
  snapTurn,
} from './snapping';

const neighbour = (name: string, x: number, y: number, w = 300, h = 120): Neighbour => ({
  name,
  box: { x, y, w, h },
  lines: 'all',
  isSolid: true,
  like: { size: { w, h }, deg: 0 },
});
const plot = { w: 1500, h: 800 };
const edge: Neighbour = {
  name: 'the plot',
  box: { x: 0, y: 0, ...plot },
  lines: 'edges',
  isSolid: false,
  like: null,
};
const around = (neighbours: Neighbour[], more: Partial<Around> = {}): Around => ({
  neighbours: [edge, ...neighbours],
  plot,
  turn: 0,
  reach: 15,
  step: 10,
  ...more,
});
const box = (x: number, y: number, w = 300, h = 120): Bounds => ({ x, y, w, h });
const far = box(1200, 680);
const rest = (b: Bounds, neighbours: Neighbour[], home = far, more?: Partial<Around>) => {
  const snap = snapMove(b, home, 'all', around(neighbours, more));
  return { ...snap, x: b.x + snap.by.x, y: b.y + snap.by.y };
};

describe('a thing that is moved', () => {
  it('comes to rest on the grid when nothing is near', () => {
    expect(rest(box(503.2, 337.8), [])).toMatchObject({ x: 500, y: 340, lines: [], gaps: [] });
    expect(rest(box(503.2, 337.8), [], far, { step: 5 })).toMatchObject({ x: 505, y: 340 });
  });

  it.each([
    [0, 500, 340],
    // 800 − 120 − y is what is seen from the left, and x from the top.
    [90, 500, 335],
    [180, 503, 335],
    [270, 503, 340],
  ] as const)('counts the grid from the left and top that are seen, turned %i', (turn, x, y) => {
    const odd = { ...plot, w: 1503, h: 805 };
    const at = rest(box(501.2, 337.2, 300, 120), [], far, { turn, plot: odd });
    expect(at.x).toBeCloseTo(x);
    expect(at.y).toBeCloseTo(y);
  });

  it('lines up its edges with those of a neighbour, and says where', () => {
    const at = rest(box(508, 412), [neighbour('Bed 1', 500, 200)]);
    expect(at.x).toBe(500);
    expect(at.lines).toContainEqual({ axis: 'x', at: 500, from: 200, to: 530 });
    expect(at.lines).toContainEqual({ axis: 'x', at: 800, from: 200, to: 530 });
    // Both edges are in line, so the line through the middle would say nothing new.
    expect(at.lines.filter((l) => l.axis === 'x')).toHaveLength(2);
  });

  it('lines up one edge with the opposite one', () => {
    expect(rest(box(806, 700), [neighbour('Bed 1', 500, 400)]).x).toBe(800);
  });

  it('lines up middles when the sizes differ', () => {
    const at = rest(box(595, 420, 100, 100), [neighbour('Bed 1', 500, 200)]);
    expect(at.x).toBe(600);
    expect(at.lines).toEqual([{ axis: 'x', at: 650, from: 200, to: 520 }]);
  });

  it('takes the nearest of several', () => {
    const others = [neighbour('Bed 1', 500, 200), neighbour('Bed 2', 512, 560)];
    expect(rest(box(509, 400), others).x).toBe(512);
    expect(rest(box(503, 400), others).x).toBe(500);
  });

  it('leaves alone what is too far off', () => {
    expect(rest(box(508, 700, 300, 40), [neighbour('Bed 1', 500, 200)]).x).toBe(510);
  });

  it('uses the edges of the plot from the inside only', () => {
    expect(rest(box(8, 672), []).x).toBe(0);
    expect(rest(box(1212, 672), [], box(0, 0)).x).toBe(1200);
    // Its right side near the left edge of the plot.
    expect(rest(box(-292, 300), []).x).toBe(-290);
  });

  it('goes back to where it was, so that it moves straight in one direction', () => {
    const at = rest(box(640, 338), [], box(500, 333));
    expect(at).toMatchObject({ x: 640, y: 333, lines: [] });
  });

  it('only uses the middle of a tree', () => {
    const tree: Neighbour = { ...neighbour('Plum tree', 400, 200, 300, 300), lines: 'middle' };
    expect(rest(box(408, 560, 100, 100), [tree]).x).toBe(410);
    expect(rest(box(508, 560, 100, 100), [tree]).x).toBe(500);
    const snap = snapMove(box(508, 560, 100, 100), far, 'middle', around([tree]));
    expect(snap.by.x).toBe(-8);
    // A trunk does not stand on the edge of a bed. It goes to the grid.
    const bed = neighbour('Bed 1', 340, 400);
    expect(snapMove(box(346, 560, 0, 0), far, 'middle', around([bed])).by.x).toBe(4);
  });
});

describe('equal gaps', () => {
  const row = [neighbour('Bed 1', 0, 400), neighbour('Bed 2', 340, 400)];

  it('puts a bed as far from the next one as the others are apart', () => {
    const at = rest(box(688, 400), row);
    expect(at.x).toBe(680);
    expect(at.gaps).toContainEqual({ axis: 'x', from: 640, to: 680, at: 460 });
    expect(at.gaps).toContainEqual({ axis: 'x', from: 300, to: 340, at: 460 });
  });

  it('does so before the row as well as after it', () => {
    const at = rest(box(112, 400), [neighbour('Bed 2', 460, 400), neighbour('Bed 3', 800, 400)]);
    expect(at.x).toBe(120);
  });

  it('puts a bed half way between two others', () => {
    const at = rest(box(408, 400, 200, 120), [neighbour('A', 0, 400), neighbour('B', 700, 400)]);
    expect(at.x).toBe(400);
    expect(at.gaps).toEqual([
      { axis: 'x', from: 300, to: 400, at: 460 },
      { axis: 'x', from: 600, to: 700, at: 460 },
    ]);
  });

  it('works down the plot too', () => {
    const column = [neighbour('Bed 1', 0, 0), neighbour('Bed 4', 0, 180)];
    const at = rest(box(0, 352), column);
    expect(at.y).toBe(360);
    expect(at.gaps).toContainEqual({ axis: 'y', from: 300, to: 360, at: 150 });
  });

  it('does not count a path, or what is not in the same row', () => {
    const path = { ...neighbour('Path', 0, 400), isSolid: false };
    expect(rest(box(688, 400), [path, neighbour('Bed 2', 340, 400)]).gaps).toEqual([]);
    expect(rest(box(688, 500), row).gaps).toEqual([]);
  });

  it('does not count the gap that the thing itself stands in, or lies over', () => {
    // The two others are 240 apart, with this one between them, on top of the lower one, or beyond.
    const column = [neighbour('Bed 2', 340, 370), neighbour('Bed 8', 340, 730)];
    expect(rest(box(340, 560), column).gaps).toEqual([
      { axis: 'y', from: 490, to: 550, at: 490 },
      { axis: 'y', from: 670, to: 730, at: 490 },
    ]);
    expect(rest(box(340, 690), column).gaps).toEqual([]);
  });

  it('does not draw a gap that the thing lies over', () => {
    const post = neighbour('Post', 340, 400, 5);
    const at = rest(box(270, 400, 100), [
      neighbour('Bed 1', 0, 400),
      post,
      neighbour('Bed 2', 410, 400),
    ]);
    expect(at).toMatchObject({ x: 270, gaps: [] });
  });

  it('is not drawn to overlap, because others do or because there is no room', () => {
    const over = [neighbour('Bed 1', 0, 400), neighbour('Bed 2', 277, 400)];
    expect(rest(box(556, 400), over).x).toBe(560);
    const tight = [neighbour('Bed 1', 0, 400), neighbour('Bed 2', 590, 400)];
    expect(rest(box(297, 400), tight).x).toBe(300);
  });

  it('says nothing about things that touch or overlap', () => {
    const touching = [neighbour('A', 0, 400), neighbour('B', 300, 400)];
    expect(rest(box(600, 400), touching).gaps).toEqual([]);
    expect(rest(box(150, 400), [neighbour('A', 0, 400)]).gaps).toEqual([]);
  });
});

describe('a side or a corner', () => {
  it('goes to the nearest line in reach, or to the grid', () => {
    expect(snapTo(507, [500, 512], around([]))).toBe(512);
    expect(snapTo(484, [500], around([]))).toBe(480);
  });

  it('shows the line that it shares with others', () => {
    const near = nearby(box(500, 400), [
      neighbour('Bed 1', 500, 200),
      neighbour('Bed 2', 860, 400),
    ]);
    expect(near).toHaveLength(2);
    expect(linesAt(800, 'x', box(500, 400), near)).toEqual([
      { axis: 'x', at: 800, from: 200, to: 520 },
    ]);
    expect(linesAt(810, 'x', box(500, 400), near)).toEqual([]);
  });
});

describe('an angle', () => {
  it('prefers a quarter turn, then steps of 15 degrees', () => {
    expect(snapTurn(5, [])).toBe(0);
    expect(snapTurn(355, [])).toBe(0);
    expect(snapTurn(95, [])).toBe(90);
    expect(snapTurn(99, [])).toBe(90);
    expect(snapTurn(101, [])).toBe(105);
    expect(snapTurn(37, [])).toBe(30);
    expect(snapTurn(351, [])).toBe(0);
    expect(snapTurn(348, [])).toBe(345);
  });

  it('takes the angle of a neighbour, or stands square to it', () => {
    const turned = { ...neighbour('Bed 1', 0, 0), like: { size: { w: 300, h: 120 }, deg: 22 } };
    expect(snapTurn(24, [turned])).toBe(22);
    expect(snapTurn(110, [turned])).toBe(112);
    expect(snapTurn(30, [turned])).toBe(30);
    // Neither is out of reach when they are close to each other.
    const skewed = { ...turned, like: { size: { w: 300, h: 120 }, deg: 5 } };
    expect([1, 2, 3, 6, 9, 10, 91, 94].map((deg) => snapTurn(deg, [skewed]))).toEqual([
      0, 0, 5, 5, 5, 0, 90, 95,
    ]);
  });
});
