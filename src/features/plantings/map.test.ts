import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Bed, Rect } from '@/domain/types';
import type { MapLayout, Scene } from '@/map/types';
import { supports } from './map';
import { looksOn } from './model/looks';
import { aBed, aGrown, libraryCrop } from './model/test-grown';

const today = '2027-01-05';
const beans = {
  ...aGrown(
    today,
    libraryCrop('runner-bean'),
    { support: 'wigwam' },
    {
      catalogue: { crop: libraryCrop, variety: () => undefined },
    },
  ),
};
const layoutWith = (...beds: Pick<Bed, 'id' | 'shape'>[]) => ({ beds }) as unknown as MapLayout;
const sceneWith = (over: Partial<Scene> = {}) =>
  ({
    layout: layoutWith(aBed),
    stored: layoutWith(aBed),
    plants: looksOn([beans], [aBed], today),
    crops: 'drawn',
    ...over,
  }) as Scene;
type Placed = { at: { x: number; y: number } };
const drawnIn = (scene: Scene) => renderHook(() => supports.useNodes(scene)).result.current;

describe('the supports on the map', () => {
  it('are drawn over the plants, each where it stands on the plot', () => {
    const nodes = drawnIn(sceneWith());
    expect(nodes.length).toBeGreaterThan(1);
    for (const node of nodes) {
      expect(node).toMatchObject({ band: 'plants', type: 'art' });
      const { x, y } = (node as unknown as Placed).at;
      expect(x > 40 && x < 340 && y > 60 && y < 180).toBe(true);
    }
    expect(new Set(nodes.map(({ key }) => key)).size).toBe(nodes.length);
  });

  it('go away with the crops, in a view about something else', () => {
    expect(drawnIn(sceneWith({ crops: 'none' }))).toEqual([]);
    expect(drawnIn(sceneWith({ crops: 'rows' }))).toEqual([]);
  });

  it('go away with their bed', () => {
    expect(drawnIn(sceneWith({ layout: layoutWith() }))).toEqual([]);
  });

  it('stay where they stand while a corner of the bed is dragged, and move with the bed', () => {
    const [first] = drawnIn(sceneWith()) as unknown as Placed[];
    const { x, y, w, h } = aBed.shape as Rect;
    const smaller = {
      ...aBed,
      shape: { type: 'rect', x: x + 30, y: y + 20, w: w - 30, h: h - 20 },
    };
    const moved = { ...aBed, shape: { type: 'rect', x: x + 30, y: y + 20, w, h } };
    const [resized] = drawnIn(
      sceneWith({ layout: layoutWith(smaller as Bed) }),
    ) as unknown as Placed[];
    expect(resized?.at).toEqual(first?.at);
    const [carried] = drawnIn(
      sceneWith({ layout: layoutWith(moved as Bed) }),
    ) as unknown as Placed[];
    expect(carried?.at).toEqual({ x: (first?.at.x ?? 0) + 30, y: (first?.at.y ?? 0) + 20 });
  });

  it('are the same marks again while only the day changes', () => {
    const at = (date: string) => sceneWith({ date, plants: looksOn([beans], [aBed], date) });
    const { result, rerender } = renderHook((scene: Scene) => supports.useNodes(scene), {
      initialProps: at(today),
    });
    const [first] = result.current;
    rerender(at('2027-01-06'));
    expect(result.current[0]).toBe(first);
  });
});
