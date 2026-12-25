/** A small picture of an outline with a letter at every side, to find a side of the list by. */
import { boundsOfPoints, distanceToSegment, type Vec } from '@/domain/geometry';
import type { Polygon } from '@/domain/types';
import type { MapTurn } from '@/map';
import { ellOf, quarterTurn } from './form';
import { type Size, toSeen } from './shape';

/** How wide and high a letter is with its frame. */
export const LETTER_PX = 22;
/** From a side to the middle of its letter, and how far that is when there is no room beside it. */
const BESIDE_PX = LETTER_PX / 2 + 5;
const FURTHER_PX = BESIDE_PX + LETTER_PX;
/** A long thin bed is drawn wider than it is, so that the letters of an L find room in it. */
const NARROWEST_PX = 76;
/** The least length of a side of an L in the picture, however small its notch or thin its arm. */
const SHORTEST_PX = 32;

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
  const drawn = points.map(({ x, y }) => ({
    x: w / 2 + (x - box.x - box.w / 2) * byX,
    y: h / 2 + (y - box.y - box.h / 2) * byY,
  }));
  const corners = ellOf(polygon) ? withRoom(drawn) : drawn;
  return { corners, letters: lettersOf(corners, { w, h }) };
}

/** An L whose inner corner stands far enough from the outer sides for a letter beside each side. */
function withRoom(corners: Vec[]): Vec[] {
  const box = boundsOfPoints(corners);
  const moved = (at: number, from: number, to: number) => {
    const isOuter = at < from + 0.01 || at > to - 0.01; // sums of fractions are not exact
    return isOuter ? at : Math.min(Math.max(at, from + SHORTEST_PX), to - SHORTEST_PX);
  };
  return corners.map(({ x, y }) => ({
    x: moved(x, box.x, box.x + box.w),
    y: moved(y, box.y, box.y + box.h),
  }));
}

/**
 * Where along its side a letter can stand: in the middle, or nearer to one end where the letters of
 * other sides are in its way, as they are in a small notch.
 */
const SHARES = [0.5, 0.3, 0.7, 0.1, 0.9];

/** Outside the outline where that is clear, so that nothing stands in the notch of an L twice. */
function lettersOf(corners: readonly Vec[], { w, h }: Size): Vec[] {
  const sides = corners.map((a, i) => [a, corners[(i + 1) % corners.length] as Vec] as const);
  const doubleArea = sides.reduce((sum, [a, b]) => sum + a.x * b.y - b.x * a.y, 0);
  const letters: Vec[] = [];
  for (const [i, [a, b]] of sides.entries()) {
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const outwards = doubleArea > 0 ? 1 / length : -1 / length;
    const places = SHARES.flatMap((share) =>
      [BESIDE_PX, -BESIDE_PX, FURTHER_PX, -FURTHER_PX].map((px) => ({
        px: Math.abs(px),
        x: a.x + (b.x - a.x) * share + (b.y - a.y) * outwards * px,
        y: a.y + (b.y - a.y) * share - (b.x - a.x) * outwards * px,
      })),
    );
    /**
     * How good a place is: 1 where a letter has all the room that it needs, and next to nothing less
     * where another side is closer to it than its own.
     */
    const worth = ({ x, y, px }: Vec & { px: number }) => {
      const others = sides.filter((_, j) => j !== i);
      const gap = Math.min(...others.map(([a, b]) => distanceToSegment({ x, y }, a, b)));
      const room = Math.min(
        1,
        ...letters.map((l) => Math.max(Math.abs(l.x - x), Math.abs(l.y - y)) / LETTER_PX),
        gap / (LETTER_PX / 2),
        Math.min(x, w - x, y, h - y) / (LETTER_PX / 2),
      );
      return gap < px ? room - 0.01 : room;
    };
    letters.push(places.reduce((best, place) => (worth(place) > worth(best) ? place : best)));
  }
  return letters;
}
