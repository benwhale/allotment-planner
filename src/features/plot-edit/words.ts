/** Sizes and places as they are seen on the screen, in words. */
import { rotationOf } from '@/domain/geometry';
import type { Shape } from '@/domain/types';
import type { MapTurn } from '@/map';
import { formatLength, formatSize, type LengthUnit } from '@/ui/format';
import type { Grip } from './model/handles';
import { type Mark, type Plot, placeOf } from './model/shape';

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
  const now = grip.type === 'turn' ? `Turned ${rotationOf(shape)}°` : formatSize(shape, unit, turn);
  return same ? [now, `Same as ${same}`] : [now];
}
