import { cornerShift, translate, type Vec } from './geometry';
import { sameContent } from './sync';
import type { Bed, EarlierPlace, ISODate, Planting, Shape } from './types';

/**
 * What a bed has round it. Nobody has to say what the sides of a raised bed are made of: boards are
 * the usual thing. A bed at ground level has none.
 */
export const edgingOf = ({
  raised,
  edging = raised ? 'timber' : 'none',
}: Pick<Bed, 'raised' | 'edging'>): NonNullable<Bed['edging']> => edging;

/**
 * Whether a bed is gardened no-dig, with compost on top each year. Where nobody has said, any bed is
 * but one for crops that stay. One for vegetables still is in a year of rest.
 */
export const isNoDig = ({
  use,
  noDig = use !== 'perennial',
}: Pick<Bed, 'use' | 'noDig'>): boolean => noDig;

type Placed = Pick<Bed, 'shape' | 'earlier'>;

/**
 * The earlier places of a bed once it gets another shape today. However often it is moved in one day,
 * that is one move, and none if it ends where it began. A bed that is new was never anywhere else.
 */
export function earlierAfter(
  { shape: was, earlier = [] }: Placed,
  shape: Shape,
  today: ISODate,
  isNew = false,
): EarlierPlace[] | undefined {
  const by = cornerShift(was, shape);
  const places = earlier.map((place) => ({
    ...place,
    corner: { x: place.corner.x + by.x, y: place.corner.y + by.y },
  }));
  const last = places.at(-1);
  if (last && last.until >= today) {
    const { corner } = last;
    if (sameContent(last.shape, shape) && corner.x === 0 && corner.y === 0) places.pop();
  } else if (!isNew) {
    places.push({ until: today, shape: was, corner: by });
  }
  return places.length > 0 ? places : undefined;
}

/** The whole plot has been measured from another corner, so all the places of a bed have. */
export const placesMoved = (
  { shape, earlier }: Placed,
  by: Vec,
): Required<Pick<Bed, 'shape'>> & {
  earlier: EarlierPlace[] | undefined;
} => ({
  shape: translate(shape, by.x, by.y),
  earlier: earlier?.map((place) => ({ ...place, shape: translate(place.shape, by.x, by.y) })),
});

/** Whether a crop was cleared before its bed was last moved or resized. */
export function wasOverBefore(
  { actual, bedId }: Pick<Planting, 'actual' | 'bedId'>,
  { earlier }: Pick<Bed, 'earlier'>,
): boolean {
  const last = earlier?.at(-1);
  return Boolean(bedId && last && actual.clear && actual.clear <= last.until);
}

const placeOn = ({ earlier = [] }: Placed, date: ISODate): EarlierPlace | undefined =>
  earlier.find(({ until }) => date < until);

const bedsThen = new WeakMap<object, Map<EarlierPlace, object>>();

/** A bed as it lay on a day. The same object again for the same place. */
export function bedOn<T extends Placed>(bed: T, date: ISODate): T {
  const place = placeOn(bed, date);
  if (!place) return bed;
  const known = bedsThen.get(bed) ?? new Map<EarlierPlace, object>();
  bedsThen.set(bed, known);
  const then = (known.get(place) as T | undefined) ?? { ...bed, shape: place.shape };
  known.set(place, then);
  return then;
}

const layoutsThen = new WeakMap<object, Map<string, object>>();

/** The plot with its beds as they lay on a day. The same object again while no bed differs. */
export function layoutOn<T extends { beds: readonly (Placed & { id: string })[] }>(
  layout: T,
  date: ISODate,
): T {
  const key = layout.beds
    .map((bed) => {
      const place = placeOn(bed, date);
      return place ? `${bed.id} ${place.until}` : '';
    })
    .join('|');
  if (/^\|*$/.test(key)) return layout;
  const known = layoutsThen.get(layout) ?? new Map<string, object>();
  layoutsThen.set(layout, known);
  const beds = layout.beds.map((bed) => bedOn(bed, date));
  const then = (known.get(key) as T | undefined) ?? { ...layout, beds };
  known.set(key, then);
  return then;
}

/**
 * How far the ground of a crop has to move to be measured from the corner that its bed had, for a bed
 * out of `bedOn`. Null for a bed as it is now. What has the whole bed has no ground of its own to move.
 */
export function shiftThen({ shape, earlier = [] }: Placed): Vec | null {
  const place = earlier.find((then) => then.shape === shape);
  return place ? { x: 0 - place.corner.x, y: 0 - place.corner.y } : null;
}
