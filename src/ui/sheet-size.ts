/** The three heights of a bottom sheet, and how it moves between them. */
export type SheetSize = 'peek' | 'half' | 'full';

const larger: Record<SheetSize, SheetSize> = { peek: 'half', half: 'full', full: 'full' };
const smaller: Record<SheetSize, SheetSize> = { peek: 'peek', half: 'peek', full: 'half' };

/** What the header's button, or a tap on the header, does. */
export const sizeAfterTap: Record<SheetSize, SheetSize> = { ...larger, full: 'peek' };

const PULL_PX = 48;
const PULL_PX_PER_MS = 0.25;

/**
 * A steady pull moves the sheet one height, even when it is too slow to be a flick and stops short
 * of half way there. `movedPx` is negative for a pull upwards.
 */
export function sizeAfterPull(size: SheetSize, movedPx: number, ms: number): SheetSize {
  const isPull = Math.abs(movedPx) >= PULL_PX && Math.abs(movedPx) >= ms * PULL_PX_PER_MS;
  if (!isPull) return size;
  return movedPx < 0 ? larger[size] : smaller[size];
}
