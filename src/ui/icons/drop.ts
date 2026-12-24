/**
 * The drop that empties: the mark of a bed's water state, in a stamp and on a map plate
 * (docs/02-design.md §5.2). Plain numbers and a path, so the map can draw the same drop.
 */

/** A drop in a 24 by 24 box. */
export const DROP_PATH = 'M12 3C12 3 5 11 5 15.5a7 7 0 0 0 14 0C19 11 12 3 12 3z';

const TOP = 3;
const FOOT = 22.5;

/**
 * Where the water stands for each third. A drop is wide at the foot, so thirds of its height
 * would look too full: these lines look like a third and two thirds.
 */
const LINES = [FOOT, 17.5, 13, TOP];

/** The height of the water line in the drop's box, for a share of full from 0 to 1. */
export function waterline(fill: number): number {
  const share = Math.min(1, Math.max(0, Number.isFinite(fill) ? fill : 0)) * 3;
  const below = Math.min(2, Math.floor(share));
  const from = LINES[below] ?? FOOT;
  const to = LINES[below + 1] ?? TOP;
  return from + (to - from) * (share - below);
}
