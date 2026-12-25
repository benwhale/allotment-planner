import { describe, expect, it } from 'vitest';
import type { Shape } from '@/domain/types';
import { isOutside, movedIn, plotResized, seenSize, wayIn } from './plot-size';

const plot = { w: 1500, h: 800 };
const topLeft = { x: -1, y: -1 } as const;
const rect = (x: number, y: number, w: number, h: number, rotationDeg?: number): Shape => ({
  type: 'rect',
  x,
  y,
  w,
  h,
  ...(rotationDeg && { rotationDeg }),
});

describe('the plot with another size', () => {
  it('is measured as it is seen', () => {
    expect(seenSize(plot, 0)).toEqual(plot);
    expect(seenSize(plot, 90)).toEqual({ w: 800, h: 1500 });
    expect(seenSize(seenSize(plot, 270), 270)).toEqual(plot);
  });

  it('keeps everything where it is from the corner that stays', () => {
    const larger = { w: 1600, h: 850 };
    const by = (x: -1 | 1, y: -1 | 1) => plotResized(plot, larger, { x, y }, 0).by;
    expect(plotResized(plot, larger, topLeft, 0)).toEqual({ size: larger, by: { x: 0, y: 0 } });
    expect(by(1, -1)).toEqual({ x: 100, y: 0 });
    expect(by(-1, 1)).toEqual({ x: 0, y: 50 });
    expect(by(1, 1)).toEqual({ x: 100, y: 50 });
  });

  it('means the corner that is seen on a map that is turned', () => {
    // A quarter clockwise, the bottom left of the plot is at the top left.
    const seen = { w: 850, h: 1600 };
    expect(plotResized(plot, seen, topLeft, 90)).toEqual({
      size: { w: 1600, h: 850 },
      by: { x: 0, y: 50 },
    });
    expect(plotResized(plot, seen, topLeft, 270)).toEqual({
      size: { w: 1600, h: 850 },
      by: { x: 100, y: 0 },
    });
  });
});

describe('what stands beside the plot', () => {
  it('is whatever reaches past its edge', () => {
    expect(isOutside(rect(0, 0, 1500, 800), plot)).toBe(false);
    expect(isOutside(rect(1480, 0, 40, 800), plot)).toBe(true);
    expect(isOutside(rect(-5, 0, 40, 90), plot)).toBe(true);
    expect(isOutside(rect(100, 700, 300, 120), plot)).toBe(true);
    // Its corners are out, although the box that is stored is not.
    expect(isOutside(rect(0, 0, 300, 120, 45), plot)).toBe(true);
  });

  it('is moved in by no more than it has to be', () => {
    expect(movedIn(rect(1480, 700, 40, 120), plot)).toEqual(rect(1460, 680, 40, 120));
    expect(movedIn(rect(-20, -30, 40, 120), plot)).toEqual(rect(0, 0, 40, 120));
    expect(wayIn(rect(100, 100, 300, 120), plot)).toEqual({ x: 0, y: 0 });
    const turned = movedIn(rect(1400, 700, 300, 120, 30), plot);
    expect(isOutside(turned, plot)).toBe(false);
  });

  it('begins on the plot when it is longer than that', () => {
    expect(movedIn(rect(200, 100, 1800, 60), plot)).toEqual(rect(0, 100, 1800, 60));
    expect(isOutside(rect(0, 100, 1800, 60), plot)).toBe(false);
  });
});
