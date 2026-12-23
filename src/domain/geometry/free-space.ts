import type { Rect, Shape } from '../types';
import { area, bounds, contains } from './shapes';

interface Grid {
  cols: number;
  rows: number;
  cell: number;
  x: number;
  y: number;
  free: boolean[];
}

/** Marks the cells of a bed that no region covers. Bed and regions share one coordinate space. */
function freeGrid(bed: Shape, taken: Shape[], cell: number): Grid {
  const b = bounds(bed);
  const cols = Math.max(1, Math.floor(b.w / cell));
  const rows = Math.max(1, Math.floor(b.h / cell));
  const free: boolean[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const p = { x: b.x + (col + 0.5) * cell, y: b.y + (row + 0.5) * cell };
      free.push(contains(bed, p) && !taken.some((t) => contains(t, p)));
    }
  }
  return { cols, rows, cell, x: b.x, y: b.y, free };
}

/** Square centimetres of the bed that no region covers, estimated on a grid. */
export function freeArea(bed: Shape, taken: Shape[], cellCm = 5): number {
  const { free } = freeGrid(bed, taken, cellCm);
  const all = freeGrid(bed, [], cellCm).free.filter(Boolean).length;
  return all === 0 ? 0 : (free.filter(Boolean).length / all) * area(bed);
}

/**
 * The largest upright free rectangle in a bed, or null when none is at least `minCm` each way.
 * Work in bed-local coordinates so that a turned bed is upright.
 */
export function largestFreeRect(
  bed: Shape,
  taken: Shape[],
  { cellCm = 5, minCm = 15 }: { cellCm?: number; minCm?: number } = {},
): Rect | null {
  const grid = freeGrid(bed, taken, cellCm);
  const minCells = Math.ceil(minCm / cellCm);
  const heights = new Array<number>(grid.cols).fill(0);
  let best: { col: number; row: number; w: number; h: number } | null = null;

  // For each row, treat the free cells above as a histogram and take the best box ending there.
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      heights[col] = grid.free[row * grid.cols + col] ? (heights[col] ?? 0) + 1 : 0;
    }
    for (let left = 0; left < grid.cols; left++) {
      let h = Number.POSITIVE_INFINITY;
      for (let right = left; right < grid.cols; right++) {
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
  return {
    type: 'rect',
    x: Math.round(grid.x + best.col * cellCm),
    y: Math.round(grid.y + best.row * cellCm),
    w: best.w * cellCm,
    h: best.h * cellCm,
  };
}
