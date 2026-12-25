import { describe, expect, it } from 'vitest';
import type { Rect } from '../types';
import { cut, groundOf, maskFor, maskOf, PARTS, regionOf } from './parts';

const rect = (x: number, y: number, w: number, h: number): Rect => ({ type: 'rect', x, y, w, h });
const long = rect(0, 0, 300, 120);

describe('a bed in twelve parts', () => {
  it('is cut across its longer side', () => {
    expect(cut(long, { from: 0, to: 6 })).toEqual(rect(0, 0, 150, 120));
    expect(cut(long, { from: 6, to: 9 })).toEqual(rect(150, 0, 75, 120));
    expect(cut(rect(0, 0, 120, 300), { from: 6, to: 12 })).toEqual(rect(0, 150, 120, 150));
  });

  it('leaves no gap between two parts, whatever the length of the bed', () => {
    for (const w of [100, 305, 347, 1111]) {
      const all = Array.from({ length: PARTS }, (_, n) =>
        cut(rect(0, 0, w, 90), { from: n, to: n + 1 }),
      );
      expect(all.reduce((sum, part) => sum + part.w, 0)).toBe(w);
      for (const [n, part] of all.entries()) expect(part.x).toBe(all[n - 1] ? part.x : 0);
      expect(all.slice(1).every((part, n) => part.x === (all[n]?.x ?? 0) + (all[n]?.w ?? 0))).toBe(
        true,
      );
    }
  });

  it('is all of the bed when nothing is cut off, so that the crop fills it', () => {
    const bed = { shape: { ...long, x: 500, y: 70 } };
    expect(regionOf(bed, { from: 0, to: 12 })).toBeUndefined();
    expect(regionOf(bed, { from: 0, to: 11 })).toEqual(rect(0, 0, 275, 120));
  });

  it('starts from the largest rectangle in a bed of another shape', () => {
    expect(groundOf({ shape: { ...long, x: 500, y: 70 } })).toEqual(long);
    const corner = groundOf({
      shape: {
        type: 'polygon',
        points: [
          [0, 0],
          [400, 0],
          [400, 100],
          [100, 100],
          [100, 200],
          [0, 200],
        ],
      },
    });
    expect((corner?.w ?? 0) * (corner?.h ?? 0)).toBeGreaterThan(400 * 100 * 0.9);
  });

  it('knows which parts something stands in, and does not mind a corner', () => {
    expect(maskOf(long, undefined)).toBe(maskFor({ from: 0, to: 12 }));
    expect(maskOf(long, rect(0, 0, 150, 120))).toBe(maskFor({ from: 0, to: 6 }));
    // One centimetre too far.
    expect(maskOf(long, rect(0, 0, 151, 120))).toBe(maskFor({ from: 0, to: 6 }));
    // Along the bed it is in the way of all of them.
    const halves = [maskFor({ from: 0, to: 6 }), maskFor({ from: 6, to: 12 })] as const;
    expect(maskOf(long, rect(0, 0, 300, 40))).toBe(halves[0] | halves[1]);
  });

  it('knows what stands beside the parts, which is only in the way of all of the bed', () => {
    const beside = maskOf(long, rect(0, 130, 100, 100));
    expect(beside & maskFor({ from: 0, to: 11 })).toBe(0);
    expect(beside & maskFor({ from: 0, to: 12 })).not.toBe(0);
  });
});
