import type { Bounds } from './shapes';

export function snapTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/** Snaps to steps of `stepDeg`, with a wider pull towards 0, 90, 180 and 270. */
export function snapAngle(deg: number, stepDeg = 15, detentDeg = 6): number {
  const turn = ((deg % 360) + 360) % 360;
  const right = snapTo(turn, 90);
  if (Math.abs(turn - right) <= detentDeg) return right % 360;
  return snapTo(turn, stepDeg) % 360;
}

export interface SnapGuide {
  axis: 'x' | 'y';
  at: number;
}

/**
 * Snaps a moving box so that an edge or its centre lines up with an edge or centre of a target.
 * Returns the shift to apply and the guide lines to draw. An axis with no match keeps the grid.
 */
export function snapBounds(
  moving: Bounds,
  targets: Bounds[],
  { toleranceCm, gridCm }: { toleranceCm: number; gridCm: number },
): { dx: number; dy: number; guides: SnapGuide[] } {
  const guides: SnapGuide[] = [];
  const axis = (name: 'x' | 'y', size: 'w' | 'h') => {
    const lines = (b: Bounds) => [b[name], b[name] + b[size] / 2, b[name] + b[size]];
    let best: { shift: number; at: number } | null = null;
    for (const at of targets.flatMap(lines)) {
      for (const own of lines(moving)) {
        const shift = at - own;
        if (Math.abs(shift) <= toleranceCm && (!best || Math.abs(shift) < Math.abs(best.shift))) {
          best = { shift, at };
        }
      }
    }
    if (best) {
      guides.push({ axis: name, at: best.at });
      return best.shift;
    }
    return snapTo(moving[name], gridCm) - moving[name];
  };
  return { dx: axis('x', 'w'), dy: axis('y', 'h'), guides };
}
