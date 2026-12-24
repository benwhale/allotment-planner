/**
 * The canvas for built things drawn to scale: a shed, a water butt, a compost bay. It knows the
 * footprint and where the sun is once the drawing has been turned into place.
 */
import type { Shape } from '../../domain/types';
import { type Art, Canvas } from './art';
import { corners, type Light, lightFor } from './light';
import type { Pen, Point } from './pen';
import { type Rng, rng } from './rng';

/** A footprint in its own space: centred on the origin and not yet turned. */
export interface Form {
  /** Width and height in centimetres. For a circle both are its diameter. */
  w: number;
  h: number;
  kind: 'rect' | 'round' | 'outline';
  /** The corners of an `outline`. */
  points?: Point[];
}

/** Where a drawing made in its own space goes on the plot: move to `x, y`, then turn. */
export interface Placing {
  x: number;
  y: number;
  rotationDeg: number;
  form: Form;
}

/**
 * Reads a stored shape as a footprint and where to put it. A shape turns about the middle of its
 * box as it was before turning, so that is where the drawing's origin goes.
 */
export function placingOf(shape: Shape): Placing {
  if (shape.type === 'circle') {
    const form: Form = { w: shape.r * 2, h: shape.r * 2, kind: 'round' };
    return { x: shape.cx, y: shape.cy, rotationDeg: 0, form };
  }
  const rotationDeg = shape.rotationDeg ?? 0;
  if (shape.type === 'rect') {
    return {
      x: shape.x + shape.w / 2,
      y: shape.y + shape.h / 2,
      rotationDeg,
      form: { w: shape.w, h: shape.h, kind: 'rect' },
    };
  }
  const xs = shape.points.map((p) => p[0]);
  const ys = shape.points.map((p) => p[1]);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const [x, y] = [left + w / 2, top + h / 2];
  const points = shape.points.map(([px, py]): Point => [px - x, py - y]);
  return { x, y, rotationDeg, form: { w, h, kind: 'outline', points } };
}

/**
 * A rectangle's own directions: along its longer side and across it. A shed's ridge, a tunnel's
 * hoops and a bench's slats all follow the long side whichever way the rectangle was drawn.
 */
export interface Lie {
  long: number;
  short: number;
  /** A point given as distance along and across, from the middle. */
  at(along: number, across: number): Point;
  /** Which side across is towards the sun: -1 or 1. */
  sunSide: number;
}

export class Sketch extends Canvas {
  readonly light: Light;
  readonly rand: Rng;

  constructor(
    readonly form: Form,
    turnDeg: number,
    seed: number,
    salt: string,
  ) {
    super();
    this.light = lightFor(turnDeg);
    this.rand = rng(seed, salt);
  }

  get lie(): Lie {
    const { w, h } = this.form;
    const flat = w >= h;
    const lightAcross = flat ? this.light.y : this.light.x;
    return {
      long: Math.max(w, h),
      short: Math.min(w, h),
      at: (along, across) => (flat ? [along, across] : [across, along]),
      sunSide: lightAcross > 0 ? -1 : 1,
    };
  }

  /** The footprint as a path, grown or shrunk. Only a rectangle or a circle can be. */
  trace(pen: Pen, grow = 0): Pen {
    const { form } = this;
    if (form.kind === 'round') return pen.circle(0, 0, form.w / 2 + grow);
    if (form.kind === 'outline' && form.points) return pen.polygon(form.points);
    return pen.polygon(corners(form.w, form.h, grow));
  }

  /** A rectangle given along and across the footprint, from its middle. */
  slab(pen: Pen, along: number, across: number, long: number, wide: number): Pen {
    const { at } = this.lie;
    return pen.polygon([
      at(along - long / 2, across - wide / 2),
      at(along + long / 2, across - wide / 2),
      at(along + long / 2, across + wide / 2),
      at(along - long / 2, across + wide / 2),
    ]);
  }

  /** A straight line given along and across the footprint. */
  run(pen: Pen, a1: number, c1: number, a2: number, c2: number): Pen {
    const { at } = this.lie;
    const [[x1, y1], [x2, y2]] = [at(a1, c1), at(a2, c2)];
    return pen.line(x1, y1, x2, y2);
  }

  art(): Art {
    const { w, h } = this.form;
    return { box: [-w / 2, -h / 2, w, h], layers: this.layers, accentFallback: 'leafLime' };
  }
}
