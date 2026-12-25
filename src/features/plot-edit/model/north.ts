/** Which way the top of the map faces, as a compass says it: 0 is north and 90 is east. */
import { normaliseDeg } from '@/domain/geometry';
import type { MapTurn } from '@/map';

/** The plot stores how far north is turned from the top, clockwise, before the map is turned. */
export const headingOf = (northBearingDeg: number, turn: MapTurn): number =>
  normaliseDeg(-(northBearingDeg + turn));

/** What the plot stores when the top of the map, as it is seen, faces this way. */
export const northFor = (heading: number, turn: MapTurn): number => normaliseDeg(-(heading + turn));

const points = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
] as const;

/** The nearest of eight points of the compass. */
export const compassPoint = (heading: number): string =>
  points[Math.round(normaliseDeg(heading) / 45) % 8] as string;
