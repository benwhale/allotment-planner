/**
 * A water butt seen from the side, as if it had a glass wall: the mark of how full it is, in a stamp
 * and on a map plate. Plain numbers and paths, so that the map can draw the same butt.
 */

const [LEFT, WIDE, RIM, FOOT] = [5, 14, 3, 21];

/** The butt in a 24 by 24 box. */
export const BUTT_PATH = `M${LEFT} ${RIM}h${WIDE}V${FOOT}H${LEFT}z`;

/** The height of the water line in the butt's box, for a share of full from 0 to 1. */
export function buttWaterline(fill: number): number {
  const share = Math.min(1, Math.max(0, Number.isFinite(fill) ? fill : 0));
  return FOOT - share * (FOOT - RIM);
}

/** The water in it, as a path. */
export const buttWater = (fill: number): string =>
  `M${LEFT} ${buttWaterline(fill)}h${WIDE}V${FOOT}H${LEFT}z`;
