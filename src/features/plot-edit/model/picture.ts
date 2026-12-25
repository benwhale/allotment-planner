/** A small picture of an outline with a letter at every side, to find a side of the list by. */
import { boundsOfPoints, distanceToSegment, type Vec } from '@/domain/geometry';
import type { Polygon } from '@/domain/types';
import type { MapTurn } from '@/map';
import { quarterTurn } from './form';
import { type Size, toSeen } from './shape';

/** How wide and high a letter is with its frame. */
export const LETTER_PX = 22;
/** From a side to the middle of its letter, and how far that is when there is no room beside it. */
const BESIDE_PX = LETTER_PX / 2 + 5;
const FURTHER_PX = BESIDE_PX + LETTER_PX;
/** A long thin bed is drawn wider than it is, so that the letters of an L find room in it. */
const NARROWEST_PX = 76;

export interface Picture {
  corners: Vec[];
  /** The middle of each letter, in the order of the sides. */
  letters: Vec[];
}

/**
 * An outline as large as a picture of this size has room for. It has the same side at the top as on
 * the map, but a bed that lies at an angle there is upright here, which leaves the most room.
 */
export function pictureOf(polygon: Polygon, turn: MapTurn, { w, h }: Size): Picture {
  const quarter = quarterTurn(polygon, turn);
  const points = polygon.points.map(([x, y]) => toSeen({ x, y }, quarter));
  const box = boundsOfPoints(points);
  const margin = BESIDE_PX + LETTER_PX / 2 + 1;
  const room = { w: w - margin * 2, h: h - margin * 2 };
  const scale = Math.min(room.w / box.w, room.h / box.h);
  const by = (size: number, most: number) =>
    Math.min(most, Math.max(size * scale, NARROWEST_PX)) / size;
  const [byX, byY] = [by(box.w, room.w), by(box.h, room.h)];
  const corners = points.map(({ x, y }) => ({
    x: w / 2 + (x - box.x - box.w / 2) * byX,
    y: h / 2 + (y - box.y - box.h / 2) * byY,
  }));
  return { corners, letters: lettersOf(corners) };
}

/** Outside the outline where that is clear, so that nothing stands in the notch of an L twice. */
function lettersOf(corners: readonly Vec[]): Vec[] {
  const sides = corners.map((a, i) => [a, corners[(i + 1) % corners.length] as Vec] as const);
  const doubleArea = sides.reduce((sum, [a, b]) => sum + a.x * b.y - b.x * a.y, 0);
  const letters: Vec[] = [];
  for (const [i, [a, b]] of sides.entries()) {
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const outwards = doubleArea > 0 ? 1 / length : -1 / length;
    const at = (px: number): Vec => ({
      x: (a.x + b.x) / 2 + (b.y - a.y) * outwards * px,
      y: (a.y + b.y) / 2 - (b.x - a.x) * outwards * px,
    });
    const isClear = (place: Vec) =>
      letters.every(
        (l) => Math.abs(l.x - place.x) >= LETTER_PX || Math.abs(l.y - place.y) >= LETTER_PX,
      ) && sides.every(([a, b], j) => j === i || distanceToSegment(place, a, b) >= LETTER_PX / 2);
    const places = [BESIDE_PX, -BESIDE_PX, FURTHER_PX, -FURTHER_PX].map(at);
    letters.push(places.find(isClear) ?? (places[0] as Vec));
  }
  return letters;
}
