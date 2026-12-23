import type { Rect, Shape } from '../types';
import { area, type Bounds, bounds, contains, samplePoints, type Vec } from './shapes';

/** Square centimetres of the bed that no region covers, by sampling. One shared coordinate space. */
export function freeArea(bed: Shape, taken: Shape[], cells = 60): number {
  const points = samplePoints(bed, cells);
  if (points.length === 0) return 0;
  const free = points.filter((p) => !taken.some((t) => contains(t, p)));
  return (free.length / points.length) * area(bed);
}

/**
 * The largest upright free rectangle in a bed, or null when none is at least `minCm` each way.
 * Work in bed-local coordinates so that a turned bed is upright.
 */
export function largestFreeRect(
  bed: Shape,
  taken: Shape[],
  options: { cellCm?: number; minCm?: number } = {},
): Rect | null {
  return largestRectWhere(
    bounds(bed),
    (p) => contains(bed, p) && !taken.some((t) => contains(t, p)),
    options,
  );
}

/** The largest upright rectangle in a box whose every grid cell passes a test at its corners. */
export function largestRectWhere(
  box: Bounds,
  isFree: (p: Vec) => boolean,
  { cellCm = 5, minCm = 15 }: { cellCm?: number; minCm?: number } = {},
): Rect | null {
  const cols = Math.floor(box.w / cellCm);
  const rows = Math.floor(box.h / cellCm);
  const minCells = Math.ceil(minCm / cellCm);
  // Just inside the corners, so that cells may touch what is next to them.
  const probes = [0.02, 0.5, 0.98].flatMap((u) => [0.02, 0.5, 0.98].map((v) => [u, v] as const));
  const free = (row: number, col: number) =>
    probes.every(([u, v]) =>
      isFree({ x: box.x + (col + u) * cellCm, y: box.y + (row + v) * cellCm }),
    );

  const heights = new Array<number>(cols).fill(0);
  let best: { col: number; row: number; w: number; h: number } | null = null;
  // For each row, treat the free cells above as a histogram and take the best box ending there.
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      heights[col] = free(row, col) ? (heights[col] ?? 0) + 1 : 0;
    }
    for (let left = 0; left < cols; left++) {
      let h = Number.POSITIVE_INFINITY;
      for (let right = left; right < cols; right++) {
        h = Math.min(h, heights[right] ?? 0);
        if (h < minCells) break;
        const w = right - left + 1;
        if (w >= minCells && (!best || w * h > best.w * best.h)) {
          best = { col: left, row: row - h + 1, w, h };
        }
      }
    }
  }
  if (!best) return null;
  // Round inwards: a turned or circular bed can have a box that is not in whole centimetres.
  // Adding 0 turns the -0 that Math.ceil can give into 0.
  const x = Math.ceil(box.x + best.col * cellCm - 1e-6) + 0;
  const y = Math.ceil(box.y + best.row * cellCm - 1e-6) + 0;
  return {
    type: 'rect',
    x,
    y,
    w: Math.floor(box.x + (best.col + best.w) * cellCm + 1e-6) - x,
    h: Math.floor(box.y + (best.row + best.h) * cellCm + 1e-6) - y,
  };
}
