/** Sizes and places as they are seen on the screen, in words. */
import { rotationOf, unrotatedBounds } from '@/domain/geometry';
import type { Shape } from '@/domain/types';
import type { MapTurn } from '@/map';
import { formatLength, formatSize, type LengthUnit } from '@/ui/format';
import type { Grip } from './model/handles';
import { isSideways, type Mark, type Plot, placeOf } from './model/shape';

/** The size across and then down: "1.2 × 3 m", or "1.8 m across" for something round. */
export function sizeWords(shape: Shape, turn: MapTurn, unit: LengthUnit): string {
  if (shape.type === 'circle' || !isSideways(shape, turn)) return formatSize(shape, unit);
  const { w, h } = unrotatedBounds(shape);
  return formatSize({ type: 'rect', x: 0, y: 0, w: h, h: w }, unit);
}

/** What the label beside the finger says while a thing is dragged, a line for each number. */
export function dragWords(
  shape: Shape,
  grip: Grip,
  same: string | null,
  { plot, turn, unit, mark }: { plot: Plot; turn: MapTurn; unit: LengthUnit; mark: Mark },
): string[] {
  if (grip.type === 'move') {
    const { x, y } = placeOf(shape, plot, turn, mark);
    return [`${formatLength(x, unit)} from the left`, `${formatLength(y, unit)} from the top`];
  }
  const now = grip.type === 'turn' ? `Turned ${rotationOf(shape)}°` : sizeWords(shape, turn, unit);
  return same ? [now, `Same as ${same}`] : [now];
}
