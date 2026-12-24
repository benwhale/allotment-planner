/** Straight lines across the plot: what a sunbeam or slanting rain passes over. */
import { contains, outline, type Vec } from '../geometry';
import type { Shape } from '../types';

/** A shape with its corners worked out once, because many rays are tried against it. */
export interface Outlined {
  shape: Shape;
  corners: Vec[];
}

export function outlined(shape: Shape): Outlined {
  return { shape, corners: shape.type === 'circle' ? [] : outline(shape) };
}

/** The stretches of a ray from `p` that lie over a shape, as distances from `p`, nearest first. */
export function stretchesOver({ shape, corners }: Outlined, p: Vec, dir: Vec): [number, number][] {
  if (shape.type === 'circle') {
    const { cx, cy, r } = shape;
    const along = (cx - p.x) * dir.x + (cy - p.y) * dir.y;
    const off = (cx - p.x) * dir.y - (cy - p.y) * dir.x;
    if (Math.abs(off) >= r) return [];
    const half = Math.sqrt(r * r - off * off);
    return along + half <= 0 ? [] : [[Math.max(0, along - half), along + half]];
  }
  const hits: number[] = contains(shape, p) ? [0] : [];
  for (const [i, a] of corners.entries()) {
    const b = corners[(i + 1) % corners.length] as Vec;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const cross = dir.x * ey - dir.y * ex;
    if (Math.abs(cross) < 1e-9) continue;
    const t = ((a.x - p.x) * ey - (a.y - p.y) * ex) / cross;
    const u = ((a.x - p.x) * dir.y - (a.y - p.y) * dir.x) / cross;
    if (t > 1e-6 && u >= 0 && u < 1) hits.push(t);
  }
  hits.sort((a, b) => a - b);
  const stretches: [number, number][] = [];
  for (let i = 0; i + 1 < hits.length; i += 2) {
    stretches.push([hits[i] as number, hits[i + 1] as number]);
  }
  return stretches;
}
