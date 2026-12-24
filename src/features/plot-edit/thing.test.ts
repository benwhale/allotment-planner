import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Shape } from '@/domain/types';
import { type MapLayout, type Scene, type SceneNode, useMapStore } from '@/map';
import { checkMe, gridPath, metreGrid } from './layers';
import { linesOf, neighboursOf, type Thing, thingOf } from './thing';

const rect = (x: number, y: number, w: number, h: number, rotationDeg?: number): Shape => ({
  type: 'rect',
  x,
  y,
  w,
  h,
  ...(rotationDeg && { rotationDeg }),
});
const layout = {
  plot: { widthCm: 1000, heightCm: 650 },
  areas: [
    { id: 'path', kind: 'path', shape: rect(0, 0, 1000, 600) },
    { id: 'hedge', kind: 'hedge', shape: rect(960, 0, 40, 600), needsConfirm: true },
  ],
  beds: [
    { id: 'one', name: 'Bed 1', shape: rect(100, 200, 300, 120) },
    { id: 'two', name: 'Bed 2', shape: rect(500, 200, 300, 120, 90), needsConfirm: true },
  ],
  trees: [
    { id: 'tree', name: 'Plum tree', x: 700, y: 260, canopyRadiusCm: 80, needsConfirm: true },
  ],
  structures: [
    { id: 'shed', name: 'Shed', kind: 'shed', shape: rect(20, 20, 200, 150) },
    { id: 'butt', name: 'Butt', kind: 'waterbutt', shape: rect(230, 20, 60, 60) },
  ],
} as unknown as MapLayout;
const found = (kind: Thing['target']['kind'], id: string) => thingOf(layout, { kind, id }) as Thing;

afterEach(() => useMapStore.setState({ mode: 'view', turn: 0 }));

describe('a thing on the plot', () => {
  it('has a name and a shape, whatever it is', () => {
    expect(found('bed', 'one')).toMatchObject({ name: 'Bed 1', isGround: false });
    expect(found('area', 'path')).toMatchObject({ name: 'Path', isGround: true });
    expect(found('area', 'hedge')).toMatchObject({ name: 'Hedge', isGround: false });
    expect(found('tree', 'tree').shape).toEqual({ type: 'circle', cx: 700, cy: 260, r: 80 });
    expect(thingOf(layout, { kind: 'bed', id: 'gone' })).toBeNull();
    expect(thingOf(layout, null)).toBeNull();
  });

  it('is lined up with everything else and with the edges of the plot', () => {
    const near = neighboursOf(layout, found('bed', 'one'));
    const byName = Object.fromEntries(near.map((n) => [n.name, n]));
    expect(near).toHaveLength(7);
    expect(byName['Bed 1']).toBeUndefined();
    expect(byName['']).toMatchObject({ box: { x: 0, y: 0, w: 1000, h: 650 }, lines: 'edges' });
    // Beds have the size of beds. A path has no gap beside it, nor does a tree above everything.
    expect(byName['Bed 2']).toMatchObject({
      isSolid: true,
      like: { size: { w: 300, h: 120 }, deg: 90 },
    });
    expect(byName.Path).toMatchObject({ lines: 'all', isSolid: false, like: null });
    expect(byName['Plum tree']).toMatchObject({ lines: 'middle', isSolid: false, like: null });
    expect(byName.Shed).toMatchObject({ lines: 'all', isSolid: true, like: null });
    expect(linesOf(found('tree', 'tree'))).toBe('middle');
  });

  it('is compared in size with its own sort only', () => {
    const near = neighboursOf(layout, found('structure', 'shed'));
    expect(near.filter((n) => n.like)).toEqual([]);
  });
});

describe('the marks for what nobody has checked', () => {
  const marks = (turn: 0 | 90 | 180 | 270, on = layout) => {
    useMapStore.setState({ turn });
    const { result } = renderHook(() => checkMe.useNodes({ layout: on } as unknown as Scene));
    return result.current as (SceneNode & { type: 'mark' })[];
  };

  it('stand on every thing that needs one, at the corner seen at the bottom right', () => {
    const byKey = (turn: 0 | 90) => Object.fromEntries(marks(turn).map((n) => [n.key, n.at]));
    const upright = byKey(0);
    expect(Object.keys(upright)).toEqual(['check-me:hedge', 'check-me:two', 'check-me:tree']);
    expect(upright['check-me:hedge']).toEqual({ x: 1000, y: 600 });
    expect(upright['check-me:two']?.x).toBeCloseTo(710);
    expect(upright['check-me:two']?.y).toBeCloseTo(410);
    expect(upright['check-me:tree']?.x).toBeCloseTo(700 + 80 * Math.SQRT1_2, 0);
    // What is seen on the right is the top of the plot, and what is seen lower is its right.
    expect(byKey(90)['check-me:hedge']).toEqual({ x: 1000, y: 0 });
  });

  it('go when somebody has looked', () => {
    const checked = <T extends object>(rows: T[]) =>
      rows.map((r) => ({ ...r, needsConfirm: false }));
    const { areas, beds, trees } = layout;
    const seen = { areas: checked(areas), beds: checked(beds), trees: checked(trees) };
    expect(marks(0, { ...layout, ...seen })).toEqual([]);
  });
});

describe('the grid', () => {
  it('has a line every metre from the left and the top that are seen', () => {
    expect(gridPath({ w: 250, h: 150 }, 0)).toBe('M100 0V150M200 0V150M0 100H250');
    expect(gridPath({ w: 250, h: 150 }, 90)).toBe('M100 0V150M200 0V150M0 50H250');
    expect(gridPath({ w: 250, h: 150 }, 180)).toBe('M150 0V150M50 0V150M0 50H250');
    expect(gridPath({ w: 200, h: 100 }, 0)).toBe('M100 0V100');
  });

  it('shows only while the layout is edited', () => {
    const { result, rerender } = renderHook(() =>
      metreGrid.useNodes({ layout } as unknown as Scene),
    );
    expect(result.current).toEqual([]);
    useMapStore.setState({ mode: 'edit' });
    rerender();
    expect(result.current).toHaveLength(1);
  });
});
