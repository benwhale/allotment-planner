import { describe, expect, it } from 'vitest';
import type { Polygon, Rect, Shape } from '../types';
import {
  applyPinch,
  area,
  areaM2,
  bounds,
  type Camera,
  centroid,
  clipRegion,
  contains,
  cornerShift,
  distanceToShape,
  fitBounds,
  freeArea,
  gapBetween,
  intersectionArea,
  isSideways,
  largestFreeRect,
  localBedShape,
  overlapFraction,
  overlaps,
  pointsEvery,
  refitRegion,
  regionToWorld,
  rotateShape,
  samplePoints,
  screenToWorld,
  toBedLocal,
  toWorld,
  translate,
  worldToScreen,
  zoomAt,
} from '.';

const rect = (x: number, y: number, w: number, h: number, rotationDeg?: number): Rect => ({
  type: 'rect',
  x,
  y,
  w,
  h,
  ...(rotationDeg === undefined ? {} : { rotationDeg }),
});
const lShape: Shape = {
  type: 'polygon',
  points: [
    [0, 0],
    [200, 0],
    [200, 100],
    [100, 100],
    [100, 200],
    [0, 200],
  ],
};
const circle: Shape = { type: 'circle', cx: 50, cy: 50, r: 50 };
/** An L of two borders, each 6 m long. */
const borders = (wide: number): Polygon => ({
  type: 'polygon',
  points: [
    [0, 0],
    [wide, 0],
    [wide, 600 - wide],
    [600, 600 - wide],
    [600, 600],
    [0, 600],
  ],
});
const line: Polygon = { type: 'polygon', points: borders(60).points.map(([x]) => [x, 0]) };

describe('shapes', () => {
  it('measures area', () => {
    expect(areaM2(rect(0, 0, 300, 120))).toBeCloseTo(3.6);
    expect(area(lShape)).toBe(30_000);
    expect(area(circle)).toBeCloseTo(Math.PI * 2500);
  });

  it('finds bounds after rotation', () => {
    const b = bounds(rect(0, 0, 300, 100, 90));
    expect(b.x).toBeCloseTo(100);
    expect(b.y).toBeCloseTo(-100);
    expect(b.w).toBeCloseTo(100);
    expect(b.h).toBeCloseTo(300);
  });

  it('finds the centroid of an L', () => {
    const c = centroid(lShape);
    expect(c.x).toBeCloseTo(83.33, 1);
    expect(c.y).toBeCloseTo(83.33, 1);
  });

  it('tests points against each kind of shape', () => {
    expect(contains(lShape, { x: 150, y: 150 })).toBe(false);
    expect(contains(lShape, { x: 50, y: 150 })).toBe(true);
    expect(contains(circle, { x: 2, y: 2 })).toBe(false);
    expect(contains(rect(0, 0, 300, 100, 90), { x: 150, y: 190 })).toBe(true);
    expect(contains(rect(0, 0, 300, 100, 90), { x: 10, y: 50 })).toBe(false);
  });

  it('measures the gap to a shape', () => {
    expect(distanceToShape(rect(0, 0, 100, 100), { x: 130, y: 140 })).toBeCloseTo(50);
    expect(distanceToShape(rect(0, 0, 100, 100), { x: 50, y: 50 })).toBe(0);
    expect(distanceToShape(circle, { x: 200, y: 50 })).toBeCloseTo(100);
  });

  it('has points on a shape that is thinner than its grid is wide', () => {
    expect(samplePoints(rect(0, 0, 100, 100), 4)).toHaveLength(16);
    const points = samplePoints(borders(60), 4);
    expect(points.length).toBeGreaterThanOrEqual(4);
    // On both arms, by their length.
    expect(points.filter((p) => p.x < 60).length).toBeCloseTo(points.length / 2, -1);
    expect(samplePoints(line, 4)).toEqual([]);
  });

  it('has points no further apart than asked, and more of them on a longer shape', () => {
    // Five along and three across, which is the fewest each way.
    expect(pointsEvery(rect(0, 0, 300, 120), 60)).toHaveLength(15);
    const row = pointsEvery(rect(0, 0, 1300, 120), 60).filter((p) => p.y < 40);
    expect(row).toHaveLength(22);
    expect((row[1]?.x ?? 0) - (row[0]?.x ?? 0)).toBeLessThanOrEqual(60);
    const narrow = pointsEvery(borders(25), 60);
    expect(narrow.length).toBeGreaterThanOrEqual(10);
    expect(narrow.filter((p) => p.x < 25).length).toBeCloseTo(narrow.length / 2, -1);
    expect(pointsEvery(line, 60)).toEqual([]);
    // Not hundreds of thousands on a field.
    expect(pointsEvery(rect(0, 0, 30_000, 30_000), 60)).toHaveLength(1600);
  });

  it('estimates overlap', () => {
    expect(overlapFraction(rect(0, 0, 100, 100), rect(50, 0, 100, 100))).toBeCloseTo(0.5);
    expect(intersectionArea(rect(0, 0, 100, 100), rect(50, 50, 400, 400))).toBeCloseTo(2500);
    expect(intersectionArea(rect(0, 0, 10, 10), rect(50, 50, 10, 10))).toBe(0);
  });

  it('finds the same overlap of upright rectangles as of the same ones drawn as polygons', () => {
    const drawn = ({ x, y, w, h }: ReturnType<typeof rect>): Shape => ({
      type: 'polygon',
      points: [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
    });
    const bed = rect(0, 0, 300, 120);
    for (const other of [rect(150, 0, 150, 120), rect(40, 30, 90, 200), rect(300, 0, 50, 50)]) {
      const near = (a: Shape, b: Shape) =>
        expect(Math.abs(overlapFraction(a, b) - overlapFraction(drawn(bed), b))).toBeLessThan(0.05);
      near(bed, other);
      near(bed, drawn(other));
    }
    expect(overlapFraction(bed, bed)).toBe(1);
    expect(overlapFraction({ ...bed, rotationDeg: 90 }, bed)).toBeCloseTo(0.4, 1);
  });

  it('keeps whole centimetres when moving and turning', () => {
    expect(translate(rect(1, 2, 30, 40), 0.6, 1.2)).toEqual(rect(2, 3, 30, 40));
    expect(rotateShape(rect(0, 0, 10, 20, 350), 20)).toEqual(rect(0, 0, 10, 20, 10));
    expect(rotateShape(circle, 45)).toEqual(circle);
    // Half a centimetre, as a sine of 30 degrees makes it. Every corner goes the same way.
    const half = Math.sin(Math.PI / 6);
    expect(half).toBeLessThan(0.5);
    expect(translate(lShape, half, half)).toEqual(lShape);
  });
});

it('tells whether the width of a shape is seen to run up and down', () => {
  expect(isSideways(rect(0, 0, 120, 300), 0)).toBe(false);
  expect(isSideways(rect(0, 0, 120, 300), 90)).toBe(true);
  expect(isSideways(rect(0, 0, 120, 300, 90), 90)).toBe(false);
  expect(isSideways(rect(0, 0, 120, 300, 30), 0)).toBe(false);
  expect(isSideways(rect(0, 0, 120, 300, 60), 0)).toBe(true);
});

describe('two shapes', () => {
  const bed = rect(0, 0, 300, 120);
  const circle: Shape = { type: 'circle', cx: 360, cy: 60, r: 40 };

  it('overlap, whether they are in line, turned, crossed or one inside the other', () => {
    expect(overlaps(bed, bed)).toBe(true);
    expect(overlaps(bed, rect(150, 0, 300, 120))).toBe(true);
    expect(overlaps(bed, rect(100, -100, 60, 400))).toBe(true); // a cross has no corner inside
    expect(overlaps(bed, rect(100, 40, 20, 20))).toBe(true);
    expect(overlaps(rect(100, 40, 20, 20), bed)).toBe(true);
    expect(overlaps(bed, circle)).toBe(false);
    expect(overlaps(bed, { ...circle, cx: 330 })).toBe(true);
    // The box round a turned bed reaches further than the bed.
    expect(overlaps(rect(0, 0, 300, 120, 45), rect(230, -70, 40, 40))).toBe(false);
    expect(overlaps(lShape, rect(100, 100, 50, 50))).toBe(false);
    expect(overlaps(lShape, rect(90, 90, 50, 50))).toBe(true);
    expect(overlaps(lShape, lShape)).toBe(true);
  });

  it('that touch do not overlap, even when rounding takes them a little over', () => {
    expect(overlaps(bed, rect(300, 0, 300, 120))).toBe(false);
    expect(overlaps(bed, rect(299, 0, 300, 120))).toBe(false);
    expect(overlaps(bed, rect(290, 0, 300, 120))).toBe(true);
    // In the corner of an L, whichever of them is asked about.
    const inCorner = rect(99, 99, 90, 90);
    expect(overlaps(lShape, inCorner)).toBe(false);
    expect(overlaps(inCorner, lShape)).toBe(false);
  });

  it('overlap in exactly the same place, whatever their shape and however they are turned', () => {
    const odd: Shape = {
      type: 'polygon',
      points: [
        [0, 0],
        [300, 0],
        [240, 120],
        [0, 120],
      ],
    };
    const missed = [bed, odd, lShape].flatMap((shape) =>
      Array.from({ length: 360 }, (_, deg) => rotateShape(shape, deg)).filter(
        (turned) => !overlaps(turned, turned),
      ),
    );
    expect(missed).toEqual([]);
  });

  it('are as far apart as where they are closest', () => {
    expect(gapBetween(bed, rect(340, 0, 300, 120))).toBe(40);
    expect(gapBetween(bed, rect(330, 160, 50, 50))).toBe(50); // corner to corner
    expect(gapBetween(bed, circle)).toBeCloseTo(20);
    expect(gapBetween(bed, rect(300, 0, 300, 120))).toBe(0);
    expect(gapBetween(bed, rect(100, 40, 20, 20))).toBe(0);
  });
});

describe('bed-local coordinates', () => {
  it.each<[string, Shape]>([
    ['upright', rect(100, 200, 300, 120)],
    ['turned', rect(100, 200, 300, 120, 35)],
    ['L-shaped', translate(lShape, 500, 40)],
  ])('round-trips a point in a bed that is %s', (_, bed) => {
    const p = { x: 40, y: 70 };
    const back = toBedLocal(bed, toWorld(bed, p));
    expect(back.x).toBeCloseTo(p.x);
    expect(back.y).toBeCloseTo(p.y);
  });

  it('carries a region with the bed when it moves and turns', () => {
    const region = rect(0, 0, 100, 120);
    expect(regionToWorld(rect(100, 200, 300, 120), region)).toEqual(rect(100, 200, 100, 120));
    const turned = regionToWorld(rect(0, 0, 300, 100, 90), rect(0, 0, 100, 100));
    // The left end of a bed turned a quarter clockwise is now its top.
    expect(turned).toEqual(rect(100, -100, 100, 100, 90));
  });

  it('gives the bed outline from 0,0', () => {
    expect(localBedShape(rect(100, 200, 300, 120, 35))).toEqual(rect(0, 0, 300, 120));
    expect(localBedShape(translate(lShape, 500, 40))).toEqual(lShape);
  });

  it('clips regions to a smaller bed', () => {
    const size = rect(0, 0, 200, 100);
    const inside = rect(0, 0, 100, 100);
    expect(clipRegion(inside, size)).toBe(inside);
    expect(clipRegion(rect(150, 0, 100, 120), size)).toEqual(rect(150, 0, 50, 100));
    expect(clipRegion(rect(250, 0, 50, 50), size)).toBeNull();
    const cut = clipRegion({ type: 'circle', cx: 200, cy: 50, r: 40 }, size);
    expect(cut?.type).toBe('polygon');
    expect(area(cut as Shape)).toBeCloseTo((Math.PI * 1600) / 2, -2);
    expect(clipRegion({ type: 'circle', cx: 400, cy: 50, r: 40 }, size)).toBeNull();
  });
});

describe('a bed that grows or shrinks', () => {
  const bed = rect(100, 200, 300, 120);
  const none = { x: 0, y: 0 };

  it('keeps its crops in place when its near sides move', () => {
    expect(cornerShift(bed, rect(100, 200, 340, 150))).toEqual(none);
    expect(cornerShift(bed, rect(70, 200, 330, 120))).toEqual({ x: 30, y: 0 });
    expect(cornerShift(bed, rect(100, 225, 300, 95))).toEqual({ x: 0, y: -25 });
    const pond: Shape = { type: 'circle', cx: 100, cy: 100, r: 50 };
    expect(cornerShift(pond, { ...pond, r: 60 })).toEqual({ x: 10, y: 10 });
  });

  it('does the same in a bed that is turned', () => {
    const turned = rect(100, 200, 300, 120, 30);
    // Its far end stays, so the middle goes half as far as the near end.
    const middle = toWorld(turned, { x: 130, y: 60 });
    const longer = rect(Math.round(middle.x) - 170, Math.round(middle.y) - 60, 340, 120, 30);
    expect(cornerShift(turned, longer)).toEqual({ x: 40, y: 0 });
    const crop = { x: 200, y: 50 };
    const [before, after] = [toWorld(turned, crop), toWorld(longer, { x: 240, y: 50 })];
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1);
  });

  it('leaves them alone in a turned bed that only grew, whatever the rounding', () => {
    for (let deg = 0; deg < 360; deg += 15) {
      const turned = rect(100, 200, 300, 120, deg);
      for (const longer of [5, 17, 100]) {
        // One end stays, so the middle goes half as far as the other, and is kept in whole cm.
        const middle = toWorld(turned, { x: (300 + longer) / 2, y: 60 });
        const [x, y] = [middle.x - (300 + longer) / 2, middle.y - 60].map(Math.round) as [
          number,
          number,
        ];
        const grown = rect(x, y, 300 + longer, 120, deg);
        expect(cornerShift(turned, grown)).toEqual(none);
        expect(cornerShift(grown, turned)).toEqual(none);
      }
    }
  });

  it('gives the way back as exactly the other way', () => {
    for (const deg of [0, 30, 90, 200]) {
      const turned = rect(100, 200, 301, 120, deg);
      // Both ends moved, by different amounts.
      const middle = toWorld(turned, { x: 163, y: 60 });
      const [x, y] = [middle.x - 177.5, middle.y - 60].map(Math.round) as [number, number];
      const grown = rect(x, y, 355, 120, deg);
      const shift = cornerShift(turned, grown);
      expect(shift.x).toBeGreaterThan(10);
      expect(cornerShift(grown, turned).x).toBe(-shift.x);
    }
  });

  it('is measured from its middle when it is turned and becomes round, and the other way', () => {
    for (const deg of [0, 30, 90, 200]) {
      for (const [w, h] of [
        [300, 120],
        [301, 121],
      ] as const) {
        const turned = rect(100, 200, w, h, deg);
        const [cx, cy] = [Math.round(100 + w / 2), Math.round(200 + h / 2)];
        const round: Shape = { type: 'circle', cx, cy, r: 60 };
        const shift = cornerShift(turned, round);
        expect(Math.abs(shift.x + 90)).toBeLessThanOrEqual(1);
        expect(Math.abs(shift.y)).toBeLessThanOrEqual(1);
        const back = cornerShift(round, turned);
        expect([back.x + shift.x, back.y + shift.y]).toEqual([0, 0]);
      }
    }
  });

  it('takes its crops along when it also goes somewhere else, or turns', () => {
    expect(cornerShift(bed, rect(600, 200, 340, 120))).toEqual(none);
    expect(cornerShift(bed, rect(100, 260, 340, 120))).toEqual(none);
    expect(cornerShift(bed, rect(70, 200, 330, 120, 90))).toEqual(none);
  });

  it('cuts exactly, wherever the bed starts', () => {
    const ground = rect(-30, 0, 200, 100);
    expect(clipRegion(rect(-30, 0, 100, 100), ground)).toEqual(rect(-30, 0, 100, 100));
    expect(clipRegion(rect(-60, 0, 300, 50), ground)).toEqual(rect(-30, 0, 200, 50));
    const round = clipRegion({ type: 'circle', cx: -30, cy: 50, r: 40 }, ground) as Shape;
    expect(bounds(round).x).toBe(-30);
  });
});

describe('beds that are not rectangles', () => {
  it('turns a polygon about the centre of its box, carrying its regions', () => {
    const bed = rotateShape(translate(lShape, 500, 40), 90);
    // The top-left arm of the L is now at the top right.
    expect(contains(bed, { x: 690, y: 50 })).toBe(true);
    expect(contains(bed, { x: 510, y: 230 })).toBe(false);
    const region = regionToWorld(bed, rect(0, 0, 100, 100));
    expect(region).toEqual(rect(600, 40, 100, 100, 90));
    expect(localBedShape(bed)).toEqual(lShape);
  });

  it('trims a region to ground that an L-shaped bed lost', () => {
    const deeper: Shape = {
      type: 'polygon',
      points: [
        [0, 0],
        [200, 0],
        [200, 50],
        [100, 50],
        [100, 200],
        [0, 200],
      ],
    };
    const region = rect(100, 0, 100, 100);
    expect(refitRegion(region, lShape, deeper)).toEqual(rect(100, 0, 100, 50));
    const kept = rect(0, 0, 100, 200);
    expect(refitRegion(kept, lShape, deeper)).toBe(kept);
    expect(refitRegion(rect(110, 60, 80, 40), lShape, deeper)).toBeNull();
  });

  it('keeps what is left of a single narrow row', () => {
    const shorter: Shape = {
      type: 'polygon',
      points: [
        [0, 0],
        [150, 0],
        [150, 100],
        [100, 100],
        [100, 200],
        [0, 200],
      ],
    };
    const row = refitRegion(rect(0, 20, 200, 10), lShape, shorter) as Rect;
    expect(row.w).toBeGreaterThanOrEqual(146);
    expect(row.w).toBeLessThanOrEqual(150);
    expect(row.h).toBeGreaterThanOrEqual(8);
  });

  it('notices a small loss of ground', () => {
    const long = rect(0, 0, 400, 120);
    expect(refitRegion(long, long, rect(0, 0, 395, 120))).toEqual(rect(0, 0, 395, 120));
  });

  it('leaves a region alone when it already overhung the bed by as much', () => {
    const region = rect(0, 0, 100, 100); // its corners are off this round bed
    expect(refitRegion(region, circle, circle)).toBe(region);
    expect(refitRegion(region, circle, { type: 'circle', cx: 60, cy: 60, r: 60 })).toBe(region);
  });
});

describe('free space', () => {
  it('finds the largest free rectangle', () => {
    const bed = rect(0, 0, 300, 120);
    expect(largestFreeRect(bed, [])).toEqual(bed);
    expect(largestFreeRect(bed, [rect(0, 0, 100, 120)])).toEqual(rect(100, 0, 200, 120));
    expect(largestFreeRect(bed, [rect(0, 0, 295, 120)])).toBeNull();
    expect(largestFreeRect(bed, [bed])).toBeNull();
    // A neighbour that is off the grid is never overlapped.
    const free = largestFreeRect(bed, [rect(0, 0, 102, 120)]) as Rect;
    expect(free.x).toBeGreaterThanOrEqual(102);
  });

  it('stays inside an L-shaped bed', () => {
    const free = largestFreeRect(lShape, []) as Rect;
    expect(free.w * free.h).toBe(20_000);
  });

  it('measures free area', () => {
    expect(freeArea(rect(0, 0, 300, 120), [rect(0, 0, 150, 120)])).toBeCloseTo(18_000);
  });
});

describe('camera', () => {
  const camera: Camera = { x: 100, y: 50, zoom: 0.5 };
  const limits = { min: 0.1, max: 4 };

  it('converts both ways', () => {
    const p = { x: 33, y: 77 };
    expect(worldToScreen(camera, screenToWorld(camera, p))).toEqual(p);
  });

  it('keeps the point under the finger when zooming, also at the limit', () => {
    const at = { x: 120, y: 200 };
    const before = screenToWorld(camera, at);
    for (const factor of [2, 100, 0.001]) {
      const after = screenToWorld(zoomAt(camera, at, factor, limits), at);
      expect(after.x).toBeCloseTo(before.x);
      expect(after.y).toBeCloseTo(before.y);
    }
  });

  it('follows the midpoint of a pinch', () => {
    const from = [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
    ] as const;
    const to = [
      { x: 80, y: 150 },
      { x: 280, y: 150 },
    ] as const;
    const world = screenToWorld(camera, { x: 150, y: 100 });
    const next = applyPinch(camera, from, to, limits);
    expect(next.zoom).toBeCloseTo(1);
    const under = screenToWorld(next, { x: 180, y: 150 });
    expect(under.x).toBeCloseTo(world.x);
    expect(under.y).toBeCloseTo(world.y);
  });

  it('fits the plot on a phone', () => {
    const fit = fitBounds({ x: 0, y: 0, w: 1520, h: 850 }, { width: 390, height: 600 }, 16, limits);
    const left = worldToScreen(fit, { x: 0, y: 425 });
    const right = worldToScreen(fit, { x: 1520, y: 425 });
    expect(left.x).toBeCloseTo(16);
    expect(right.x).toBeCloseTo(374);
    expect(left.y).toBeCloseTo(300);
  });
});
