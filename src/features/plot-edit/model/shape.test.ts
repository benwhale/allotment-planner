import { describe, expect, it } from 'vitest';
import { bounds, outline, type Vec } from '@/domain/geometry';
import type { Circle, Polygon, Rect, Shape } from '@/domain/types';
import {
  farSides,
  isSideways,
  isSound,
  keptOnPlot,
  placedAt,
  placeOf,
  resized,
  sizeOf,
  toPlot,
  toSeen,
  turnedTo,
  withCornerMoved,
  withEdgeMoved,
} from './shape';

const plot = { w: 1500, h: 800 };
const bed: Rect = { type: 'rect', x: 100, y: 200, w: 300, h: 120 };
const pond: Circle = { type: 'circle', cx: 500, cy: 300, r: 40 };
/** 800 by 340, with the bottom right corner missing. */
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
const turns = [0, 90, 180, 270] as const;

const corner = (shape: Shape, i: number) => outline(shape)[i] as Vec;
const expectNear = (a: Vec, b: Vec, cm = 1) => {
  expect(
    Math.hypot(a.x - b.x, a.y - b.y),
    `${JSON.stringify(a)} and ${JSON.stringify(b)}`,
  ).toBeLessThanOrEqual(cm);
};

describe('another size', () => {
  it('moves only the sides that were pulled', () => {
    expect(resized(bed, { w: 350, h: 120 }, { x: 1, y: 0 })).toEqual({ ...bed, w: 350 });
    expect(resized(bed, { w: 350, h: 100 }, { x: -1, y: -1 })).toEqual({
      ...bed,
      x: 50,
      y: 220,
      w: 350,
      h: 100,
    });
  });

  it.each([15, 90, 133, 270])('leaves the corner opposite in its place at %i degrees', (deg) => {
    const turned = { ...bed, rotationDeg: deg };
    const wider = resized(turned, { w: 420, h: 160 }, { x: 1, y: 1 });
    expect(sizeOf(wider)).toEqual({ w: 420, h: 160 });
    expectNear(corner(wider, 0), corner(turned, 0));
    const other = resized(turned, { w: 420, h: 160 }, { x: -1, y: -1 });
    expectNear(corner(other, 2), corner(turned, 2));
  });

  it('is never too small to take hold of again', () => {
    expect(sizeOf(resized(bed, { w: -50, h: 3 }, { x: 1, y: 1 }))).toEqual({ w: 10, h: 10 });
    expect(resized(pond, { w: 0, h: 0 }, { x: 1, y: 0 })).toEqual({ ...pond, r: 5 });
  });

  it('grows a circle on all sides', () => {
    expect(resized(pond, { w: 100, h: 100 }, { x: 1, y: 0 })).toEqual({ ...pond, r: 50 });
  });

  it('moves the outermost corners of a polygon, and keeps its other sides', () => {
    const wider = resized(ell, { w: 900, h: 340 }, { x: 1, y: 1 }) as Polygon;
    expect(wider.points).toEqual([
      [0, 0],
      [900, 0],
      [900, 250],
      [300, 250],
      [300, 340],
      [0, 340],
    ]);
    const shallower = resized(ell, { w: 800, h: 300 }, { x: 1, y: 1 }) as Polygon;
    expect(shallower.points.map(([, y]) => y)).toEqual([0, 0, 250, 250, 300, 300]);
  });

  it('does not push the outermost corners of a polygon past the next ones', () => {
    const narrow = resized(ell, { w: 100, h: 340 }, { x: 1, y: 0 }) as Polygon;
    expect(narrow.points.map(([x]) => x)).toEqual([0, 310, 310, 300, 300, 0]);
    const fromTheLeft = resized(ell, { w: 100, h: 340 }, { x: -1, y: 0 }) as Polygon;
    expect(fromTheLeft.points.map(([x]) => x)).toEqual([290, 800, 800, 300, 300, 290]);
  });

  it('leaves a polygon alone that would fold over itself', () => {
    const arrowhead: Polygon = {
      type: 'polygon',
      points: [
        [0, 0],
        [300, 10],
        [0, 100],
        [200, 20],
      ],
    };
    expect(sizeOf(resized(arrowhead, { w: 290, h: 100 }, { x: 1, y: 0 })).w).toBe(290);
    expect(resized(arrowhead, { w: 210, h: 100 }, { x: 1, y: 0 })).toBe(arrowhead);
  });
});

describe('an angle', () => {
  it('is kept from 0 up to 360, and left out when the shape is upright', () => {
    expect(turnedTo(bed, 90)).toEqual({ ...bed, rotationDeg: 90 });
    expect(turnedTo(bed, -15)).toEqual({ ...bed, rotationDeg: 345 });
    expect(turnedTo({ ...bed, rotationDeg: 90 }, 360)).toEqual(bed);
    expect(turnedTo({ ...bed, rotationDeg: 90 }, 0)).not.toHaveProperty('rotationDeg');
    expect(turnedTo(pond, 45)).toBe(pond);
  });
});

describe('the edge of the plot', () => {
  it('lets a thing hang over it, as long as its middle is on the plot', () => {
    const over: Rect = { ...bed, x: -150 };
    expect(keptOnPlot(over, plot)).toBe(over);
  });

  it('brings back what was pushed off it', () => {
    expect(keptOnPlot({ ...bed, x: -400 }, plot)).toEqual({ ...bed, x: -150 });
    expect(keptOnPlot({ ...bed, y: 5000 }, plot)).toEqual({ ...bed, y: 740 });
    expect(keptOnPlot({ ...pond, cx: 1600, cy: -20 }, plot)).toEqual({ ...pond, cx: 1500, cy: 0 });
  });
});

describe('a polygon', () => {
  it('moves one side and the corners at its ends', () => {
    const wider = withEdgeMoved(ell, 1, 50);
    expect(wider?.points[1]).toEqual([850, 0]);
    expect(wider?.points[2]).toEqual([850, 250]);
    const inner = withEdgeMoved(ell, 3, 40);
    expect(inner?.points[3]).toEqual([340, 250]);
    expect(inner?.points[4]).toEqual([340, 340]);
  });

  it('knows its outside whichever way round its corners go', () => {
    const reversed: Polygon = { type: 'polygon', points: [...ell.points].reverse() };
    const right = reversed.points.findIndex(
      ([x], i) => x === 800 && reversed.points[(i + 1) % 6]?.[0] === 800,
    );
    const wider = withEdgeMoved(reversed, right, 50);
    expect(Math.max(...(wider?.points ?? []).map(([x]) => x))).toBe(850);
  });

  it('keeps square corners square when one is moved', () => {
    expect(withCornerMoved(ell, 2, { x: 20, y: -30 })?.points).toEqual([
      [0, 0],
      [820, 0],
      [820, 220],
      [300, 220],
      [300, 340],
      [0, 340],
    ]);
  });

  it('moves a corner by itself where its sides are slanted', () => {
    const triangle: Polygon = {
      type: 'polygon',
      points: [
        [0, 0],
        [200, 50],
        [90, 300],
      ],
    };
    expect(withCornerMoved(triangle, 1, { x: 10, y: 10 })?.points).toEqual([
      [0, 0],
      [210, 60],
      [90, 300],
    ]);
  });

  it('does not move the rest of a turned polygon', () => {
    const turned = { ...ell, rotationDeg: 30 };
    const wider = withEdgeMoved(turned, 1, 60) as Polygon;
    for (const i of [0, 3, 4, 5]) expectNear(corner(wider, i), corner(turned, i));
    expect(
      Math.hypot(
        corner(wider, 1).x - corner(turned, 1).x,
        corner(wider, 1).y - corner(turned, 1).y,
      ),
    ).toBeCloseTo(60, -1);
  });

  it('refuses to fold over itself or to lose a side', () => {
    expect(withEdgeMoved(ell, 3, -400)).toBeNull(); // the inner side, out through the left one
    expect(withEdgeMoved(ell, 3, -300)).toBeNull(); // onto the left one
    expect(withCornerMoved(ell, 0, { x: 900, y: 0 })).toBeNull();
    // The step between the two arms, down to almost nothing.
    expect(withEdgeMoved(ell, 2, 80)).not.toBeNull();
    expect(withEdgeMoved(ell, 2, 87)).toBeNull();
    expect(isSound(ell.points)).toBe(true);
    // Two sides that cross like an X.
    expect(
      isSound([
        [0, 0],
        [100, 100],
        [100, 0],
        [0, 100],
      ]),
    ).toBe(false);
  });
});

describe('as it is seen', () => {
  it('turns a direction and back', () => {
    // Turned a quarter clockwise, what lies to the right on the plot is seen lower down.
    expect(toSeen({ x: 10, y: 0 }, 90)).toEqual({ x: 0, y: 10 });
    for (const turn of turns) {
      expect(toPlot(toSeen({ x: 3, y: -7 }, turn), turn)).toEqual({ x: 3, y: -7 });
    }
  });

  it('measures from the left and the top of what is on the screen', () => {
    expect(placeOf(bed, plot, 0)).toEqual({ x: 100, y: 200 });
    // The bottom of the plot is on the left: 800 − 200 − 120.
    expect(placeOf(bed, plot, 90)).toEqual({ x: 480, y: 100 });
    expect(placeOf(bed, plot, 180)).toEqual({ x: 1100, y: 480 });
    expect(placeOf(bed, plot, 270)).toEqual({ x: 200, y: 1100 });
  });

  it.each(turns)('puts a shape at a distance on a map turned %i degrees', (turn) => {
    for (const shape of [bed, pond, { ...bed, rotationDeg: 90 }, { ...ell, rotationDeg: 90 }]) {
      const moved = placedAt(shape, { x: 60 }, plot, turn);
      expect(placeOf(moved, plot, turn)).toEqual({ x: 60, y: placeOf(shape, plot, turn).y });
      expect(sizeOf(moved)).toEqual(sizeOf(shape));
    }
  });

  it('tells which way a thing lies', () => {
    expect(isSideways(bed, 0)).toBe(false);
    expect(isSideways(bed, 90)).toBe(true);
    expect(isSideways({ ...bed, rotationDeg: 90 }, 90)).toBe(false);
    expect(isSideways({ ...bed, rotationDeg: 30 }, 0)).toBe(false);
    expect(isSideways({ ...bed, rotationDeg: 60 }, 0)).toBe(true);
  });

  it.each(turns)('keeps the top left corner when a size is typed, at %i degrees', (turn) => {
    for (const deg of [0, 90, 180, 270]) {
      const shape = { ...bed, rotationDeg: deg };
      const after = resized(shape, { w: 340, h: 200 }, farSides(shape, turn));
      expect(placeOf(after, plot, turn), `turned ${deg}`).toEqual(placeOf(shape, plot, turn));
      expect(bounds(after)).not.toEqual(bounds(shape));
    }
  });

  it('goes by the way that a side mostly faces', () => {
    // The right side of the bed faces down now, and a little to the left. Its bottom faces left.
    expect(farSides({ ...bed, rotationDeg: 100 }, 0)).toEqual({ x: 1, y: -1 });
  });
});
