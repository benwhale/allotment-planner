import { describe, expect, it } from 'vitest';
import type { Vec } from '@/domain/geometry';
import type { Polygon, Rect, Shape } from '@/domain/types';
import {
  cursorOf,
  gripAt,
  type Handle,
  handlesOf,
  inReach,
  spreadOf,
  type View,
  withHandles,
  workingZoom,
} from './handles';

const bed: Rect = { type: 'rect', x: 100, y: 200, w: 300, h: 120 };
const upright: View = { zoom: 1, turn: 0 };
const of = (shape: Shape, view: View, type: Handle['type']) =>
  handlesOf(shape, view).filter((h) => h.type === type);
const places = (handles: Handle[]) => handles.map((h) => [Math.round(h.at.x), Math.round(h.at.y)]);
const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

describe('the handles of a bed', () => {
  it('stand on its corners, on its long sides, and one above it to turn it', () => {
    expect(places(of(bed, upright, 'size'))).toEqual([
      [100, 200],
      [400, 200],
      [400, 320],
      [100, 320],
      [100, 260],
      [400, 260],
      [250, 200],
      [250, 320],
    ]);
    expect(places(of(bed, upright, 'turn'))).toEqual([[250, 148]]);
  });

  it('leaves out the middle of a side that is short on the screen', () => {
    // 60 pixels deep: its corners stand 96 apart, which leaves no room between them.
    const sides = of(bed, { zoom: 0.5, turn: 0 }, 'size').slice(4);
    expect(places(sides)).toEqual([
      [250, 164],
      [250, 356],
    ]);
  });

  it('turn with it', () => {
    const [first] = of({ ...bed, rotationDeg: 90 }, upright, 'size');
    // Its own top left corner is now at the top right.
    expect(places([first as Handle])).toEqual([[310, 110]]);
  });

  it.each([
    [0, [250, 148]],
    [90, [48, 260]],
    [180, [250, 372]],
    [270, [452, 260]],
  ] as const)('put the turn handle at the top of a map turned %i degrees', (turn, at) => {
    expect(places(of(bed, { zoom: 1, turn }, 'turn'))).toEqual([at]);
  });

  it('put the turn handle at the top of a bed that is itself turned', () => {
    expect(places(of({ ...bed, rotationDeg: 180 }, upright, 'turn'))).toEqual([[250, 148]]);
  });
});

describe('the handles of something small', () => {
  const butt: Shape = { type: 'circle', cx: 500, cy: 500, r: 30 };
  const post: Rect = { type: 'rect', x: 500, y: 500, w: 20, h: 20 };

  it('stand far enough apart for a finger', () => {
    for (const shape of [butt, post]) {
      for (const zoom of [0.2, 0.5, 1, 3]) {
        const handles = of(shape, { zoom, turn: 0 }, 'size');
        for (const [i, a] of handles.entries()) {
          for (const b of handles.slice(i + 1)) {
            expect(distance(a.at, b.at) * zoom).toBeGreaterThan(48);
          }
        }
      }
    }
    expect(spreadOf(post, 1)).toEqual({ x: 4.8, y: 4.8 });
    expect(spreadOf(post, 10)).toEqual({ x: 1, y: 1 });
  });

  it('leave room to take the thing itself', () => {
    expect(gripAt(post, { x: 510, y: 510 }, upright)).toEqual({ type: 'move' });
    expect(gripAt(post, { x: 530, y: 490 }, upright)).toEqual({ type: 'move' });
    expect(gripAt(post, { x: 550, y: 555 }, upright)).toMatchObject({ sides: { x: 1, y: 1 } });
    expect(gripAt(post, { x: 610, y: 610 }, upright)).toBeNull();
  });

  it('has no turn handle when it is round', () => {
    expect(of(butt, upright, 'turn')).toEqual([]);
    expect(of(butt, upright, 'size')).toHaveLength(4);
  });
});

describe('the handles of a polygon', () => {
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

  it('stand on every corner, and on every side that is long enough', () => {
    expect(places(of(ell, upright, 'corner'))).toEqual(ell.points);
    // Not the inner side of 90 pixels.
    expect(of(ell, upright, 'edge').map((h) => h.type === 'edge' && h.edge)).toEqual([
      0, 1, 2, 4, 5,
    ]);
  });
});

describe('what a finger takes hold of', () => {
  it('is the nearest handle, the bed, or nothing', () => {
    expect(gripAt(bed, { x: 250, y: 260 }, upright)).toEqual({ type: 'move' });
    expect(gripAt(bed, { x: 390, y: 310 }, upright)).toMatchObject({ sides: { x: 1, y: 1 } });
    expect(gripAt(bed, { x: 252, y: 140 }, upright)).toMatchObject({ type: 'turn' });
    // Between a corner and the middle of a side, and closer to the latter.
    expect(gripAt(bed, { x: 95, y: 231 }, upright)).toMatchObject({ sides: { x: -1, y: 0 } });
    expect(gripAt(bed, { x: 700, y: 260 }, upright)).toBeNull();
  });

  it('reaches further outside the bed than inside it', () => {
    expect(gripAt(bed, { x: 430, y: 260 }, upright)).toMatchObject({ sides: { x: 1, y: 0 } });
    expect(gripAt(bed, { x: 370, y: 260 }, upright)).toEqual({ type: 'move' });
    expect(gripAt(bed, { x: 434, y: 260 }, upright)).toBeNull();
  });

  it('is measured on the screen, not on the plot', () => {
    // 38 cm off: 30 pixels on a map at this size.
    expect(gripAt(bed, { x: 438, y: 320 }, { zoom: 0.8, turn: 0 })).toMatchObject({ type: 'size' });
    expect(gripAt(bed, { x: 438, y: 320 }, upright)).toBeNull();
  });
});

describe('a mouse', () => {
  it('shows which way a handle goes', () => {
    expect(cursorOf({ x: 1, y: 0 }, 0)).toBe('ew-resize');
    expect(cursorOf({ x: -1, y: 0 }, 0)).toBe('ew-resize');
    expect(cursorOf({ x: 1, y: 1 }, 0)).toBe('nwse-resize');
    expect(cursorOf({ x: -1, y: 1 }, 0)).toBe('nesw-resize');
    expect(cursorOf({ x: 1, y: 0 }, 90)).toBe('ns-resize');
    expect(cursorOf({ x: 1, y: 1 }, 270)).toBe('nesw-resize');
  });
});

describe('the room to work in', () => {
  it('is close enough for the handles to stand on the corners, but not too close to look around', () => {
    expect(workingZoom(bed)).toBe(0.8);
    expect(workingZoom({ type: 'circle', cx: 0, cy: 0, r: 15 })).toBe(1.6);
  });

  it('has the whole of every handle in it', () => {
    // 52 pixels up to the turn handle, and half of its own 34.
    expect(withHandles(bed, { zoom: 1, turn: 0 })).toEqual({
      type: 'rect',
      x: 83,
      y: 131,
      w: 334,
      h: 206,
    });
    expect(withHandles(bed, { zoom: 2, turn: 0 })).toMatchObject({ x: 91.5, y: 165.5 });
  });

  it('is for the handles only where they fit, because from further off they need no less', () => {
    // 96 pixels from one to the next, with a half of each, and the turn handle at the top.
    const least = { w: 96 + 34, h: 96 + 34 / 2 + 52 + 34 / 2 };
    for (const turn of [0, 90, 180, 270] as const) {
      const view = { zoom: 0.5, turn };
      expect(inReach(bed, view, least)).toEqual(withHandles(bed, view));
      expect(inReach(bed, view, { ...least, h: least.h - 1 })).toEqual(bed);
      expect(inReach(bed, view, { ...least, w: least.w - 1 })).toEqual(bed);
    }
  });
});
