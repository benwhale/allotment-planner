import { describe, expect, it } from 'vitest';
import { Pen } from '../core/pen';
import { bounds, outline, reach, segments } from './path';

describe('reading path data back', () => {
  it('follows the pen through moves, lines, dots and closes', () => {
    const parts = segments('M1 2L5 2h0.1L5 6z');
    expect(parts.map((p) => p.letter)).toEqual(['M', 'L', 'h', 'L', 'z']);
    expect(parts[2]?.end).toEqual([5.1, 2]);
    expect(parts[4]?.end).toEqual([1, 2]);
    expect(parts[3]?.start).toEqual([5.1, 2]);
  });

  it('refuses commands that the pen never writes', () => {
    expect(() => segments('M0 0l5 5')).toThrow(/Unexpected/);
    expect(() => segments('M0 0L5')).toThrow(/takes 2/);
  });

  it('measures a circle by its edge, not by the two points its arcs end on', () => {
    const d = new Pen().circle(10, 0, 5).d;
    expect(reach(d)).toBeCloseTo(15, 1);
    const [left, top, right, bottom] = bounds(d);
    expect(left).toBeCloseTo(5, 1);
    expect(right).toBeCloseTo(15, 1);
    expect(top).toBeCloseTo(-5, 1);
    expect(bottom).toBeCloseTo(5, 1);
  });

  it('measures a turned ellipse', () => {
    const [left, top, right, bottom] = bounds(new Pen().ellipse(0, 0, 20, 5, 90).d);
    expect(right - left).toBeCloseTo(10, 0);
    expect(bottom - top).toBeCloseTo(40, 0);
  });

  it('measures part of a ring', () => {
    const points = outline(new Pen().ring(0, 0, 10, 0, 90).d);
    for (const [x, y] of points) expect(Math.hypot(x, y)).toBeCloseTo(10, 1);
    expect(Math.min(...points.map((p) => p[0]))).toBeGreaterThan(-0.1);
    expect(Math.min(...points.map((p) => p[1]))).toBeGreaterThan(-0.1);
  });

  it('measures a leaf to its tip, though the curve ends back at its base', () => {
    expect(reach(new Pen().spoon(0, 0, 30, 40, 10).d)).toBeCloseTo(40, 0);
    expect(reach(new Pen().blade(0, 0, 200, 25, 6).d)).toBeCloseTo(25, 0);
  });
});
