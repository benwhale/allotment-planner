import { describe, expect, it } from 'vitest';
import { outline, segments } from '../testing/path';
import { Pen, polar } from './pen';
import { rng } from './rng';

describe('Pen', () => {
  it('rounds to one decimal place and never writes minus zero', () => {
    const pen = new Pen().moveTo(1.26, -0.04).lineTo(2.349, 3);
    expect(pen.d).toBe('M1.3 0L2.3 3');
  });

  it('counts the commands it writes', () => {
    const pen = new Pen().rect(0, 0, 10, 10);
    expect(pen.commands).toBe(5);
    expect(segments(pen.d)).toHaveLength(5);
  });

  it('does not lift the pen to where it already is', () => {
    const pen = new Pen().spoon(0, 0, 0, 10, 4).spoon(0, 0, 90, 10, 4).spoon(0, 0, 180, 10, 4);
    // One move, then one curve for each leaf.
    expect(pen.commands).toBe(4);
    expect(pen.d.match(/M/g)).toHaveLength(1);
  });

  it('moves again once the pen has left', () => {
    const pen = new Pen().line(0, 0, 5, 5).line(0, 0, -5, 5);
    expect(pen.commands).toBe(4);
  });

  it('closes back to where the shape began', () => {
    const pen = new Pen().polygon([
      [1, 1],
      [5, 1],
      [5, 5],
    ]);
    // Already back at the start, so this move is not written.
    pen.moveTo(1, 1);
    expect(pen.commands).toBe(4);
  });

  it('draws a spoon of the length asked for, back to its base', () => {
    const pen = new Pen().spoon(2, 3, 0, 30, 8);
    const [move, curve] = segments(pen.d);
    expect(move?.end).toEqual([2, 3]);
    expect(curve?.end).toEqual([2, 3]);
    // A cubic that loops from a point reaches three quarters of the way to its handles.
    const [ax, , bx] = curve?.values ?? [];
    expect((((ax ?? 0) + (bx ?? 0)) / 2 - 2) * 0.75).toBeCloseTo(30, 0);
  });

  it('draws a heart with its point at the far end', () => {
    const pen = new Pen().heart(0, 0, 0, 20, 8);
    expect(segments(pen.d)[0]?.end).toEqual([20, 0]);
  });

  it('draws a dot as a move and a nudge, for a round-capped stroke', () => {
    const pen = new Pen().dot(4, 5);
    expect(pen.d).toBe('M4 5h0.1');
    expect(pen.commands).toBe(2);
  });

  it('draws an ellipse as two arcs', () => {
    const pen = new Pen().ellipse(0, 0, 10, 5);
    expect(pen.commands).toBe(3);
    expect(segments(pen.d).map((s) => s.letter)).toEqual(['M', 'A', 'A']);
    expect(segments(pen.d).at(-1)?.end).toEqual([-10, 0]);
  });

  it('draws both halves of an ellipse round one centre, whatever its size and turn', () => {
    // The end points are rounded to a tenth, so the line between them is rarely the exact
    // diameter. With exact radii each half would find a centre of its own and the two would meet
    // in a notch. Every point of the outline has to lie on the one true ellipse.
    const cases: [cx: number, cy: number, rx: number, ry: number, turn: number][] = [
      [0, 0, 10, 5, 0],
      [3.14, 5.92, 22.75, 22.75, 0],
      [-1.2, -1.6, 46, 41.4, 233.3],
      [7.5, -4.3, 13.5, 9.5, 47.7],
      [2.5 + 0.6 * 6.18, 2.5 + 0.8 * 6.18, 36.12, 36.12, 53.13],
      [0.04, -0.04, 3.5, 3.5, 0],
    ];
    for (const [cx, cy, rx, ry, turn] of cases) {
      const d = new Pen().ellipse(cx, cy, rx, ry, turn).d;
      const t = (-turn * Math.PI) / 180;
      const off = outline(d, 24).map(([x, y]) => {
        // The point in the ellipse's own frame, where the ellipse is a unit circle.
        const [dx, dy] = [x - cx, y - cy];
        const u = (dx * Math.cos(t) - dy * Math.sin(t)) / rx;
        const v = (dx * Math.sin(t) + dy * Math.cos(t)) / ry;
        return Math.abs(Math.hypot(u, v) - 1) * Math.min(rx, ry);
      });
      // Within the rounding of the path data: a tenth of a unit.
      expect([d, Math.max(...off) < 0.1]).toEqual([d, true]);
      // The two halves are mirror images through the centre.
      const points = outline(d, 24);
      const [a, b] = [points[11], points[35]];
      expect(((a?.[0] ?? 0) + (b?.[0] ?? 0)) / 2).toBeCloseTo(cx, 0);
      expect(((a?.[1] ?? 0) + (b?.[1] ?? 0)) / 2).toBeCloseTo(cy, 0);
    }
  });

  it('would notch an ellipse if its radii were written exactly', () => {
    // A circle of radius 8 turned 30 degrees: its ends round to (-6.9, -4) and (6.9, 4), which are
    // a little closer together than the diameter. Written with the exact radius, each arc finds a
    // centre of its own, half a unit to one side, and bulges past the true circle.
    const exact = 'M-6.9 -4A8 8 30 1 0 6.9 4A8 8 30 1 0 -6.9 -4';
    const furthest = (d: string) => Math.max(...outline(d, 24).map(([x, y]) => Math.hypot(x, y)));
    expect(furthest(exact) - 8).toBeGreaterThan(0.5);
    const drawn = new Pen().ellipse(0, 0, 8, 8, 30).d;
    expect(drawn).toBe('M-6.9 -4A7.2 7.2 30 1 0 6.9 4A7.2 7.2 30 1 0 -6.9 -4');
    expect(Math.abs(furthest(drawn) - 8)).toBeLessThan(0.1);
  });

  it('draws part of a ring clockwise, the long way round when asked', () => {
    const short = segments(new Pen().ring(0, 0, 10, 0, 90).d);
    expect(short[1]?.values.slice(3, 5)).toEqual([0, 1]);
    expect(short[1]?.end[0]).toBeCloseTo(0, 5);
    expect(short[1]?.end[1]).toBeCloseTo(10, 5);
    const long = segments(new Pen().ring(0, 0, 10, 0, 270).d);
    expect(long[1]?.values.slice(3, 5)).toEqual([1, 1]);
  });

  it('draws a frill with one curve for each scallop, ending where it began', () => {
    const pen = new Pen().frill(0, 0, 20, 14, 7);
    const parts = segments(pen.d);
    expect(parts).toHaveLength(8);
    expect(parts.at(-1)?.end).toEqual(parts[0]?.end);
  });

  it('makes the frill uneven, the same way each time, when given a random source', () => {
    const draw = (seed: number) => new Pen().frill(0, 0, 20, 14, 7, 0, rng(seed)).d;
    expect(draw(1)).toBe(draw(1));
    expect(draw(1)).not.toBe(draw(2));
    expect(draw(1)).not.toBe(new Pen().frill(0, 0, 20, 14, 7).d);
  });

  it('draws a palm leaf that starts and ends at its stalk', () => {
    const parts = segments(new Pen().palm(3, 4, 0, 30, 5).d);
    expect(parts).toHaveLength(6);
    expect(parts[0]?.end).toEqual([3, 4]);
    expect(parts.at(-1)?.end).toEqual([3, 4]);
  });

  it('draws a blade to its tip and back', () => {
    const parts = segments(new Pen().blade(0, 0, 90, 25, 5).d);
    expect(parts.map((s) => s.letter)).toEqual(['M', 'Q', 'Q']);
    expect(parts[1]?.end[0]).toBeCloseTo(0, 5);
    expect(parts[1]?.end[1]).toBeCloseTo(25, 5);
    expect(parts[2]?.end).toEqual([0, 0]);
  });

  it('draws a rounded rectangle that fits its box', () => {
    const parts = segments(new Pen().roundRect(0, 0, 40, 20, 50).d);
    for (const { end } of parts) {
      expect(end[0]).toBeGreaterThanOrEqual(0);
      expect(end[0]).toBeLessThanOrEqual(40);
      expect(end[1]).toBeGreaterThanOrEqual(0);
      expect(end[1]).toBeLessThanOrEqual(20);
    }
  });

  it('draws a smooth closed curve through the middles of its corners', () => {
    const parts = segments(
      new Pen().smooth([
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ]).d,
    );
    expect(parts).toHaveLength(5);
    expect(parts[0]?.end).toEqual([5, 0]);
    expect(parts.at(-1)?.end).toEqual([5, 0]);
  });
});

describe('polar', () => {
  it('measures angles clockwise from the x axis, with y down', () => {
    const [x, y] = polar(1, 1, 90, 10);
    expect(x).toBeCloseTo(1, 5);
    expect(y).toBeCloseTo(11, 5);
  });
});
