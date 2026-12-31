/** The edge of a shape: as SVG path data, and moved in or out for boards, string lines and roots. */
import { outline, rotationOf, type Vec } from '../domain/geometry';
import type { Shape } from '../domain/types';

const n = (value: number) => Math.round(value * 100) / 100;

/** A shape as path data, with rounded corners where asked. */
export function shapePath(shape: Shape, cornerCm = 0): string {
  if (shape.type === 'circle') {
    const { cx, cy, r } = shape;
    return `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0z`;
  }
  const ring = outline(shape);
  if (cornerCm <= 0) return `M${ring.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}Z`;
  return ring
    .map((p, i) => {
      const before = ring[(i + ring.length - 1) % ring.length] as Vec;
      const after = ring[(i + 1) % ring.length] as Vec;
      const towards = (q: Vec) => {
        const gap = Math.hypot(q.x - p.x, q.y - p.y);
        const r = Math.min(cornerCm, gap / 2);
        const t = gap === 0 ? 0 : r / gap;
        return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
      };
      const a = towards(before);
      const b = towards(after);
      return `${i === 0 ? 'M' : 'L'}${n(a.x)} ${n(a.y)}Q${n(p.x)} ${n(p.y)} ${n(b.x)} ${n(b.y)}`;
    })
    .join('')
    .concat('Z');
}

/** How far apart the bumps of a soft edge are, and how far they go in. */
const BUMP_CM = 22;
const BUMP_IN_CM = 2;
/** How far from a corner its curve begins. A right angle then loses less than the soil is in from it. */
const SOFT_CORNER_CM = 14;

/** Between 0 and 1, and the same each time for the same number. */
const uneven = (i: number) => Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1;

const between = (p: Vec, q: Vec, t: number): Vec => ({
  x: p.x + (q.x - p.x) * t,
  y: p.y + (q.y - p.y) * t,
});

/**
 * A shape as path data, the way a spade leaves it: rounded corners and a slightly uneven edge. It
 * keeps inside the shape, but for the inner corner of an L, which is rounded too.
 */
export function softPath(shape: Shape): string {
  const outer = outline(shape);
  const inner = outline(grow(shape, -BUMP_IN_CM));
  const at = ({ x, y }: Vec) => `${n(x)} ${n(y)}`;
  return outer
    .map((a, i) => {
      const next = (i + 1) % outer.length;
      const [b, c, d] = [outer[next], inner[i], inner[next]] as [Vec, Vec, Vec];
      const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const corner = Math.min(SOFT_CORNER_CM / long, 0.5);
      const [start, end] = [between(a, b, corner), between(a, b, 1 - corner)];
      const count = Math.round((long * (1 - corner * 2)) / BUMP_CM);
      const bumps = Array.from({ length: count }, (_, k) => {
        const t = corner + ((k + 0.5) / count) * (1 - corner * 2);
        return between(between(a, b, t), between(c, d, t), uneven(i * 31 + k));
      });
      const side = bumps.map((p, k) => {
        const after = bumps[k + 1];
        return `Q${at(p)} ${at(after ? between(p, after, 0.5) : end)}`;
      });
      const turn = between(b, d, uneven(next * 17));
      const onNext = outer[(next + 1) % outer.length] as Vec;
      const nextLong = Math.hypot(onNext.x - b.x, onNext.y - b.y) || 1;
      const to = between(b, onNext, Math.min(SOFT_CORNER_CM / nextLong, 0.5));
      return `${i === 0 ? `M${at(start)}` : ''}${side.join('') || `L${at(end)}`}Q${at(turn)} ${at(to)}`;
    })
    .join('')
    .concat('Z');
}

/** A pointed corner reaches no further than this many times the distance the edges move. */
const LONGEST_POINT = 2;

/**
 * Moves every edge outwards by a distance in centimetres, or inwards when it is negative. Corners
 * stay corners. A shape too narrow to shrink that far keeps a third of its width.
 */
export function grow(shape: Shape, cm: number): Shape {
  switch (shape.type) {
    case 'circle':
      return { ...shape, r: Math.max(shape.r / 3, shape.r + cm) };
    case 'rect': {
      const by = Math.max(cm, -Math.min(shape.w, shape.h) / 3);
      return {
        ...shape,
        x: shape.x - by,
        y: shape.y - by,
        w: shape.w + by * 2,
        h: shape.h + by * 2,
      };
    }
    case 'polygon': {
      const ring = outline(shape);
      // Clockwise on screen, where y points down, has a positive area.
      const way = Math.sign(
        ring.reduce((sum, p, i) => {
          const q = ring[(i + 1) % ring.length] as Vec;
          return sum + p.x * q.y - q.x * p.y;
        }, 0),
      );
      const points = ring.map((p, i): [number, number] => {
        const before = normal(ring[(i + ring.length - 1) % ring.length] as Vec, p);
        const after = normal(p, ring[(i + 1) % ring.length] as Vec);
        const both = { x: before.x + after.x, y: before.y + after.y };
        const length = Math.max(1e-6, Math.hypot(both.x, both.y));
        // Along the line between the two, until both edges have moved the whole distance.
        const reach = (Math.min(LONGEST_POINT, 2 / length) / length) * cm * way;
        return [p.x + both.x * reach, p.y + both.y * reach];
      });
      return { type: 'polygon', points };
    }
  }
}

/** The direction to the left of a line from one point to the next: outwards on a clockwise ring. */
function normal(from: Vec, to: Vec): Vec {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return { x: (to.y - from.y) / length, y: -(to.x - from.x) / length };
}

/** The corners of a shape on the plot. A circle has none. */
export const cornersOf = (shape: Shape): Vec[] =>
  shape.type === 'circle' ? [] : outline(shape).map(({ x, y }) => ({ x, y }));

/** How far a shape leans from the nearest quarter turn, and whether its sides have changed places. */
export function leanOf(shape: Shape): { leanDeg: number; isSideways: boolean } {
  const quarters = Math.round(rotationOf(shape) / 90);
  return { leanDeg: rotationOf(shape) - quarters * 90, isSideways: quarters % 2 !== 0 };
}
