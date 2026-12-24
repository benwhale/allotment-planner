/**
 * Light for things drawn to scale in centimetres. They are drawn in their own unturned space,
 * centred on the origin, and the map turns them into place. So a drawing has to be told how far it
 * will be turned, to keep its lit side facing the map's one sun.
 */
import { SUN } from '../style';
import type { Point } from './pen';

const RAD = Math.PI / 180;

export interface Light {
  /** The way shadows fall, as a unit vector in the drawing's own space. */
  readonly x: number;
  readonly y: number;
}

/** The sun as seen by a drawing that will be turned clockwise by `turnDeg`. */
export function lightFor(turnDeg = 0): Light {
  const turn = -turnDeg * RAD;
  return {
    x: SUN.x * Math.cos(turn) - SUN.y * Math.sin(turn),
    y: SUN.x * Math.sin(turn) + SUN.y * Math.cos(turn),
  };
}

/** The corners of a rectangle centred on the origin, clockwise from the top left. */
export function corners(w: number, h: number, grow = 0): Point[] {
  const [x, y] = [w / 2 + grow, h / 2 + grow];
  return [
    [-x, -y],
    [x, -y],
    [x, y],
    [-x, y],
  ];
}

/**
 * Slanting lines `pitch` apart across a rectangle centred on the origin, cut off at its edges:
 * the two ends of each. `rising` lines climb to the right.
 */
export function hatch(w: number, h: number, pitch: number, rising: boolean): [Point, Point][] {
  const lines: [Point, Point][] = [];
  const step = pitch * Math.SQRT2;
  const reach = (w + h) / 2;
  const count = Math.floor(reach / step);
  for (let i = -count; i <= count; i++) {
    const c = i * step;
    const [from, to] = [Math.max(-w / 2, c - h / 2), Math.min(w / 2, c + h / 2)];
    if (to - from < 1) continue;
    lines.push(
      rising
        ? [
            [from, c - from],
            [to, c - to],
          ]
        : [
            [from, from - c],
            [to, to - c],
          ],
    );
  }
  return lines;
}
