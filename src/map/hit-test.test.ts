import { describe, expect, it } from 'vitest';
import { layoutWith } from './dev/fixtures';
import { hitTest, nextSelection, selectable, shapeOf } from './hit-test';
import type { MapTarget } from './types';

const layout = layoutWith({
  beds: [
    { shape: { type: 'rect', x: 0, y: 0, w: 300, h: 120 } },
    { shape: { type: 'rect', x: 340, y: 0, w: 300, h: 120 } },
  ],
  trees: [{ x: 100, y: 60, canopyRadiusCm: 80 }],
  structures: [{ kind: 'waterbutt', shape: { type: 'circle', cx: 320, cy: 200, r: 20 } }],
  areas: [
    { kind: 'path', shape: { type: 'rect', x: 0, y: 120, w: 700, h: 60 } },
    { kind: 'hedge', shape: { type: 'rect', x: 0, y: 400, w: 700, h: 40 } },
  ],
});
const ids = (hits: MapTarget[]) => hits.map((h) => h.id);
const tap = (x: number, y: number, zoom = 1) =>
  ids(hitTest(selectable(layout, 'view'), { x, y }, zoom));

describe('hitTest', () => {
  it('lists everything under the finger, topmost first', () => {
    expect(tap(100, 60)).toEqual(['tree-0', 'bed-0']);
    expect(tap(280, 20)).toEqual(['bed-0']);
  });

  it('reaches for the nearest thing, but not far', () => {
    expect(tap(312, 60)).toEqual(['bed-0']);
    expect(tap(330, 60)).toEqual(['bed-1']);
    expect(tap(1000, 60)).toEqual([]);
    // The same gap is out of reach once it is wider on screen.
    expect(tap(660, 60)).toEqual(['bed-1']);
    expect(tap(660, 60, 2)).toEqual([]);
  });

  it('reaches a bed inside a tunnel before the tunnel', () => {
    const inside = layoutWith({
      beds: [{ shape: { type: 'rect', x: 50, y: 50, w: 100, h: 300 } }],
      structures: [
        { kind: 'polytunnel', shape: { type: 'rect', x: 0, y: 0, w: 300, h: 400 } },
        { kind: 'waterbutt', shape: { type: 'circle', cx: 60, cy: 60, r: 30 } },
      ],
    });
    expect(ids(hitTest(inside, { x: 100, y: 200 }, 1))).toEqual(['bed-0', 'structure-0']);
    expect(ids(hitTest(inside, { x: 250, y: 200 }, 1))).toEqual(['structure-0']);
    // Other structures stand on top of a bed.
    expect(ids(hitTest(inside, { x: 60, y: 60 }, 1))[0]).toBe('structure-1');
  });

  it('makes a small thing easier to hit when the map is zoomed out', () => {
    // At this zoom the butt is 10 px across, and this point is 5 px outside it.
    expect(tap(320, 240, 0.25)[0]).toBe('structure-0');
  });

  it('treats paths as background in View mode only', () => {
    expect(tap(600, 170)).toEqual([]);
    expect(tap(600, 420)).toEqual(['area-1']);
    const inEdit = hitTest(selectable(layout, 'edit'), { x: 600, y: 170 }, 1);
    expect(ids(inEdit)).toEqual(['area-0']);
  });

  it('can be limited to some kinds', () => {
    expect(ids(hitTest(layout, { x: 100, y: 60 }, 1, ['bed']))).toEqual(['bed-0']);
  });
});

describe('nextSelection', () => {
  const tree: MapTarget = { kind: 'tree', id: 't' };
  const bed: MapTarget = { kind: 'bed', id: 'b' };

  it('takes the top one, then the one beneath on the next tap, and round again', () => {
    expect(nextSelection([tree, bed], null)).toBe(tree);
    expect(nextSelection([tree, bed], tree)).toBe(bed);
    expect(nextSelection([tree, bed], bed)).toBe(tree);
  });

  it('keeps a lone one selected and clears on empty ground', () => {
    expect(nextSelection([bed], bed)).toBe(bed);
    expect(nextSelection([], bed)).toBeNull();
  });
});

describe('shapeOf', () => {
  it('finds the footprint of each kind, and nothing for something deleted', () => {
    expect(shapeOf(layout, { kind: 'tree', id: 'tree-0' })).toEqual({
      type: 'circle',
      cx: 100,
      cy: 60,
      r: 80,
    });
    expect(shapeOf(layout, { kind: 'area', id: 'area-1' })).toMatchObject({ y: 400 });
    expect(shapeOf(layout, { kind: 'bed', id: 'gone' })).toBeNull();
  });
});
