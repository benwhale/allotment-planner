/** Reads what a finger wants with a crop, and where it would put it down. */
import type { Vec } from '@/domain/geometry';

type PointerType = 'touch' | 'mouse' | 'pen';

/** This far, a finger means it. */
const SLOP_PX = 10;
const MOUSE_SLOP_PX = 4;

/**
 * A crop is pulled up and out of the strip, while a finger that goes sideways scrolls the strip. From
 * a panel beside the plot it is pulled to the left, and up and down scroll.
 * Undefined until it is clear which of the two it is.
 */
export function wayOf(
  { x, y }: Vec,
  type: PointerType,
  isBeside = false,
): 'out' | 'along' | undefined {
  if (type === 'mouse') return Math.hypot(x, y) > MOUSE_SLOP_PX ? 'out' : undefined;
  const [out, across] = isBeside ? [-x, y] : [-y, x];
  if (out > SLOP_PX && out > Math.abs(across)) return 'out';
  return Math.hypot(x, y) > SLOP_PX ? 'along' : undefined;
}

/** A finger hides what is under it, so a crop is carried this far above it. */
const LIFT_PX = 40;

/**
 * Where something that is carried would land. It rises as the finger sets off, so that a finger
 * that slips a little does not put it down in the bed above.
 */
export function carriedTo(from: Vec, finger: Vec, type: PointerType): Vec {
  if (type === 'mouse') return finger;
  const moved = Math.hypot(finger.x - from.x, finger.y - from.y);
  return { x: finger.x, y: finger.y - Math.min(LIFT_PX, moved) };
}
