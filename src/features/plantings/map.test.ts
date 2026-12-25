import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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
const sceneWith = (over: Partial<Scene> = {}) =>
  ({
    layout: { beds: [aBed] } as unknown as MapLayout,
    plants: looksOn([beans], [aBed], today),
    crops: 'drawn',
    ...over,
  }) as Scene;
const drawnIn = (scene: Scene) => renderHook(() => supports.useNodes(scene)).result.current;

describe('the supports on the map', () => {
  it('are drawn over the plants, each where it stands on the plot', () => {
    const nodes = drawnIn(sceneWith());
    expect(nodes.length).toBeGreaterThan(1);
    for (const node of nodes) {
      expect(node).toMatchObject({ band: 'plants', type: 'art' });
      const { x, y } = (node as { at: { x: number; y: number } }).at;
      expect(x > 40 && x < 340 && y > 60 && y < 180).toBe(true);
    }
    expect(new Set(nodes.map(({ key }) => key)).size).toBe(nodes.length);
  });

  it('go away with the crops, in a view about something else', () => {
    expect(drawnIn(sceneWith({ crops: 'none' }))).toEqual([]);
    expect(drawnIn(sceneWith({ crops: 'rows' }))).toEqual([]);
  });

  it('go away with their bed', () => {
    expect(drawnIn(sceneWith({ layout: { beds: [] } as unknown as MapLayout }))).toEqual([]);
  });
});
