/** An outline seen from one row direction: which stretches of a level line lie inside it. */
import { type Bounds, bounds, outline, rotatePoint, type Vec } from '../geometry';
import type { Shape } from '../types';

export const ORIGIN: Vec = { x: 0, y: 0 };

/** The region's outline turned back so that its rows lie level. */
export function turned(region: Shape, directionDeg: number): Vec[] {
  return outline(region).map((p) => rotatePoint(p, ORIGIN, -directionDeg));
}

export function boxOf(points: Vec[]): Bounds {
  return bounds({ type: 'polygon', points: points.map((p): [number, number] => [p.x, p.y]) });
}

export function shoelace(points: Vec[]): number {
  const twice = points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length] as Vec;
    return sum + p.x * q.y - q.x * p.y;
  }, 0);
  return Math.abs(twice) / 2;
}

export type Span = [from: number, to: number];

/** Where a level line crosses the inside of an outline. */
export function spansAt(points: Vec[], y: number): Span[] {
  const xs: number[] = [];
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length] as Vec;
    if (a.y > y !== b.y > y) xs.push(a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y));
  }
  xs.sort((a, b) => a - b);
  const spans: Span[] = [];
  for (let i = 0; i + 1 < xs.length; i += 2) spans.push([xs[i] as number, xs[i + 1] as number]);
  return spans;
}

const overlap = (a: Span[], b: Span[]): Span[] =>
  a.flatMap(([f, t]) =>
    b.flatMap(([g, u]): Span[] => {
      const span: Span = [Math.max(f, g), Math.min(t, u)];
      return span[1] > span[0] ? [span] : [];
    }),
  );

export const HAIR = 1e-3;
/** Nobody plants to the centimetre, so a region this much too small still counts as big enough. */
export const GIVE_CM = 1;

/** How many plants one row takes. Turning a bed leaves tiny errors that must not cost one. */
export const plantsAlong = (from: number, to: number, along: number): number =>
  Math.floor((to - from + GIVE_CM + HAIR) / along);

/** The stretches along which a whole strip of ground lies inside the outline. */
export function clearSpans(points: Vec[], top: number, bottom: number): Span[] {
  // The width of a strip only changes at its edges and where the outline has a corner.
  const corners = points
    .map((p) => p.y)
    .filter((y) => y > top + HAIR && y < bottom - HAIR)
    .flatMap((y) => [y - HAIR, y + HAIR]);
  return [top + HAIR, bottom - HAIR, ...corners]
    .map((y) => spansAt(points, y))
    .reduce((a, b) => overlap(a, b));
}
