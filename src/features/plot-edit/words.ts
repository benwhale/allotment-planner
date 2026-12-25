/** What the editor calls things: sizes and places as they are seen on the screen, and grounds. */
import { rotationOf } from '@/domain/geometry';
import type { Polygon, Shape, Surface } from '@/domain/types';
import type { MapTurn } from '@/map';
import { formatLength, formatSize, type LengthUnit } from '@/ui/format';
import type { Corner } from './model/form';
import type { Grip } from './model/handles';
import { type Mark, type Plot, placeOf } from './model/shape';
import { lengthOf, letterOf } from './model/sides';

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
  if (shape.type === 'polygon' && (grip.type === 'corner' || grip.type === 'edge')) {
    const at =
      grip.type === 'corner' ? [grip.corner - 1, grip.corner] : [grip.edge - 1, grip.edge + 1];
    const count = shape.points.length;
    const sides = at.map((side) => (side + count) % count).sort((a, b) => a - b);
    return sides.map(
      (side) => `Side ${letterOf(side)} ${formatLength(lengthOf(shape, side), unit)}`,
    );
  }
  const now = grip.type === 'turn' ? `Turned ${rotationOf(shape)}°` : formatSize(shape, unit, turn);
  return same ? [now, `Same as ${same}`] : [now];
}

interface SideLength {
  side: number;
  cm: number;
  /** The sides that were measured before it, the first one first. */
  typed: readonly number[];
  unit: LengthUnit;
}

/**
 * What there is to say of a length that a side was given: that it cannot be, when `now` is null, or
 * that one which was measured before could not stay as it was. A tape is never quite right, and
 * corners that are square leave no room for that.
 */
export function sideWords(
  before: Shape,
  now: Polygon | null,
  { side, cm, typed, unit }: SideLength,
): string | null {
  const long = (cm: number) => formatLength(cm, unit);
  if (!now) return `Side ${letterOf(side)} can't be ${long(cm)}. Change another first.`;
  if (before.type !== 'polygon') return null;
  const other = typed.find((s) => lengthOf(before, s) !== lengthOf(now, s));
  if (other === undefined) return null;
  const is = `Side ${letterOf(other)} is ${long(lengthOf(now, other))} now`;
  return `${is}, to fit side ${letterOf(side)}.`;
}

// ── Choices ──────────────────────────────────────────────────────────────────

const optionsOf = <T extends string>(words: Record<T, string>) =>
  (Object.entries(words) as [T, string][]).map(([value, label]) => ({ value, label }));

type CornerKey = `${Corner['x']} ${Corner['y']}`;

export const cornerOptions = optionsOf<CornerKey>({
  '-1 -1': 'Top left',
  '1 -1': 'Top right',
  '-1 1': 'Bottom left',
  '1 1': 'Bottom right',
});
export const keyOfCorner = ({ x, y }: Corner): CornerKey => `${x} ${y}`;
export function cornerFrom(key: CornerKey): Corner {
  const [x, y] = key.split(' ').map(Number) as [Corner['x'], Corner['y']];
  return { x, y };
}

export const surfaceOptions = optionsOf<Surface>({
  woodchip: 'Bark or woodchip',
  grass: 'Grass',
  gravel: 'Gravel',
  paving: 'Slabs or bricks',
  fabric: 'Landscape fabric',
  soil: 'Bare soil',
});
