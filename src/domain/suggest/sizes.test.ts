import { describe, expect, it } from 'vitest';
import { crop, list } from '@/test/drafting';
import type { Rect } from '../types';
import { sizeIn } from './sizes';

const bed = { shape: { type: 'rect', x: 0, y: 0, w: 300, h: 120 } } as Parameters<
  typeof sizeIn
>[1]['bed'];
const ground = (x: number, y: number, w: number, h: number): Rect => ({ type: 'rect', x, y, w, h });

/** In a bed of that shape, which is an ordinary one of the plot. */
function sizeOn(cropId: string, on: Rect, over: { plants?: number } = {}) {
  const [item] = list(cropId);
  if (!item) throw new Error(cropId);
  const areaM2 = (on.w * on.h) / 10_000;
  const wanted = { item: { ...item, ...over }, crop: crop(cropId), variety: undefined };
  return sizeIn(
    wanted as Parameters<typeof sizeIn>[0],
    { bed, ground: on, areaM2 },
    {
      bedM2: 3.6,
      household: 2,
    },
  );
}

describe('how much of a bed a crop gets', () => {
  it('goes by the shape of the ground and the number of plants, not by what was asked before', () => {
    const usual = ground(0, 0, 300, 120);
    const few = sizeOn('leek', usual, { plants: 10 });
    const many = sizeOn('leek', usual, { plants: 60 });
    expect(many).toBeGreaterThan(few ?? 12);
    // Another crop, another bed and then the first again.
    expect(sizeOn('courgette', usual, { plants: 3 })).toBeGreaterThan(few ?? 12);
    expect(sizeOn('leek', ground(0, 0, 600, 120), { plants: 60 })).toBeLessThan(many ?? 0);
    expect(sizeOn('leek', usual, { plants: 10 })).toBe(few);
  });

  it('is the same wherever in the bed the ground lies, and whichever way it runs', () => {
    for (const plants of [8, 25, 40]) {
      const size = sizeOn('leek', ground(0, 0, 300, 120), { plants });
      expect(sizeOn('leek', ground(137, 41, 300, 120), { plants })).toBe(size);
      expect(sizeOn('leek', ground(0, 0, 120, 300), { plants })).toBe(size);
    }
  });

  it('is nothing where not even a few plants fit in', () => {
    const corner = ground(0, 0, 20, 20);
    expect(sizeOn('winter-squash', corner)).toBeNull();
    expect(sizeOn('winter-squash', corner)).toBeNull();
  });
});
