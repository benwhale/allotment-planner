/**
 * Builds SVG path data from a small vocabulary of hand-drawn shapes: leaves, blobs, frills, dabs.
 * Angles are in degrees, clockwise from the positive x axis, with y pointing down as in SVG.
 * Every number is rounded to one decimal place, which keeps symbols small and output stable.
 */
import type { Rng } from './rng';

export type Point = readonly [number, number];

const RAD = Math.PI / 180;

/** The point `distance` away from `(x, y)` in a direction. */
export function polar(x: number, y: number, angleDeg: number, distance: number): Point {
  return [x + Math.cos(angleDeg * RAD) * distance, y + Math.sin(angleDeg * RAD) * distance];
}

function num(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

export class Pen {
  private readonly parts: string[] = [];
  /** How many path commands have been written. */
  commands = 0;
  /** Where the pen is, as written, and where its current shape began. */
  private at = '';
  private start = '';

  private push(letter: string, values: number[], end: string): this {
    this.parts.push(letter + values.map(num).join(' '));
    this.commands++;
    this.at = end;
    return this;
  }

  /** The path data. */
  get d(): string {
    return this.parts.join('');
  }

  /**
   * Lifts the pen to a new place. When it is already there nothing is written, so leaves that
   * share a base, such as a rosette, cost one command each instead of two.
   */
  moveTo(x: number, y: number): this {
    const to = `${num(x)} ${num(y)}`;
    if (to === this.at) return this;
    this.start = to;
    return this.push('M', [x, y], to);
  }

  lineTo(x: number, y: number): this {
    return this.push('L', [x, y], `${num(x)} ${num(y)}`);
  }

  quadTo(cx: number, cy: number, x: number, y: number): this {
    return this.push('Q', [cx, cy, x, y], `${num(x)} ${num(y)}`);
  }

  cubicTo(ax: number, ay: number, bx: number, by: number, x: number, y: number): this {
    return this.push('C', [ax, ay, bx, by, x, y], `${num(x)} ${num(y)}`);
  }

  close(): this {
    return this.push('z', [], this.start);
  }

  /** Writes ready-made path data that ends somewhere the pen does not track. */
  private raw(data: string, commands: number): this {
    this.parts.push(data);
    this.commands += commands;
    this.at = '';
    return this;
  }

  /** A straight stroke. */
  line(x1: number, y1: number, x2: number, y2: number): this {
    return this.moveTo(x1, y1).lineTo(x2, y2);
  }

  /** A straight stroke from a point, by direction and length. */
  ray(x: number, y: number, angleDeg: number, length: number): this {
    const [tx, ty] = polar(x, y, angleDeg, length);
    return this.line(x, y, tx, ty);
  }

  /** A curved stroke; `bend` is how far the middle is pushed sideways. */
  arcTo(x1: number, y1: number, x2: number, y2: number, bend: number): this {
    const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2];
    const length = Math.hypot(x2 - x1, y2 - y1) || 1;
    const [nx, ny] = [-(y2 - y1) / length, (x2 - x1) / length];
    return this.moveTo(x1, y1).quadTo(mx + nx * bend * 2, my + ny * bend * 2, x2, y2);
  }

  /** A curved stroke from a point, by direction and length. */
  sweep(x: number, y: number, angleDeg: number, length: number, bend: number): this {
    const [tx, ty] = polar(x, y, angleDeg, length);
    return this.arcTo(x, y, tx, ty, bend);
  }

  /** Several joined straight strokes. */
  polyline(points: readonly Point[]): this {
    points.forEach(([x, y], i) => {
      if (i === 0) this.moveTo(x, y);
      else this.lineTo(x, y);
    });
    return this;
  }

  polygon(points: readonly Point[]): this {
    return this.polyline(points).close();
  }

  rect(x: number, y: number, w: number, h: number): this {
    return this.polygon([
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]);
  }

  /** A rectangle with rounded corners. */
  roundRect(x: number, y: number, w: number, h: number, r: number): this {
    const c = Math.min(r, w / 2, h / 2);
    return this.moveTo(x + c, y)
      .lineTo(x + w - c, y)
      .quadTo(x + w, y, x + w, y + c)
      .lineTo(x + w, y + h - c)
      .quadTo(x + w, y + h, x + w - c, y + h)
      .lineTo(x + c, y + h)
      .quadTo(x, y + h, x, y + h - c)
      .lineTo(x, y + c)
      .quadTo(x, y, x + c, y)
      .close();
  }

  /** A dot, for a path that is stroked with round caps: the stroke width is its diameter. */
  dot(x: number, y: number): this {
    return this.raw(`M${num(x)} ${num(y)}h0.1`, 2);
  }

  circle(cx: number, cy: number, r: number): this {
    return this.ellipse(cx, cy, r, r);
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, turnDeg = 0): this {
    const [ax, ay] = polar(cx, cy, turnDeg + 180, rx);
    const [bx, by] = polar(cx, cy, turnDeg, rx);
    // Both radii are written a tenth small on purpose. The end points are rounded, so the line
    // between them is rarely the exact diameter; with exact radii each half would then find a
    // centre of its own and the two would meet in a notch. Radii too small to reach are scaled up
    // by the renderer until that line is the diameter, which gives both halves one centre.
    const half = `A${num(rx * 0.9)} ${num(ry * 0.9)} ${num(turnDeg)} 1 0 `;
    return this.raw(
      `M${num(ax)} ${num(ay)}${half}${num(bx)} ${num(by)}${half}${num(ax)} ${num(ay)}`,
      3,
    );
  }

  /** A slice of a circle, clockwise from one angle to another: a pie chart's wedge. */
  sector(cx: number, cy: number, r: number, fromDeg: number, toDeg: number): this {
    const span = Math.min(Math.max(toDeg - fromDeg, 0), 359.9);
    const [ax, ay] = polar(cx, cy, fromDeg, r);
    const [bx, by] = polar(cx, cy, fromDeg + span, r);
    return this.raw(
      `M${num(cx)} ${num(cy)}L${num(ax)} ${num(ay)}A${num(r)} ${num(r)} 0 ${span > 180 ? 1 : 0} 1 ${num(bx)} ${num(by)}z`,
      4,
    );
  }

  /** Part of a circle's edge, as a stroke, clockwise from one angle to another. */
  ring(cx: number, cy: number, r: number, fromDeg: number, toDeg: number): this {
    const span = Math.min(Math.max(toDeg - fromDeg, 0), 359.9);
    const [ax, ay] = polar(cx, cy, fromDeg, r);
    const [bx, by] = polar(cx, cy, fromDeg + span, r);
    return this.raw(
      `M${num(ax)} ${num(ay)}A${num(r)} ${num(r)} 0 ${span > 180 ? 1 : 0} 1 ${num(bx)} ${num(by)}`,
      2,
    );
  }

  /**
   * A leaf that is pointed where it joins the plant and round at its tip, widest two thirds of the
   * way along: a spoon. `lean` curls it to one side.
   */
  spoon(x: number, y: number, angleDeg: number, length: number, width: number, lean = 0): this {
    // A cubic that leaves and returns to the same point. The handles sit 4/3 of the length out and
    // √3 widths apart, which gives a loop of exactly this length and width.
    const [ax, ay] = polar(x, y, angleDeg, (length * 4) / 3);
    const [sx, sy] = polar(0, 0, angleDeg + 90, width * 1.732);
    const [lx, ly] = polar(0, 0, angleDeg + 90, lean);
    return this.moveTo(x, y).cubicTo(ax + sx + lx, ay + sy + ly, ax - sx + lx, ay - sy + ly, x, y);
  }

  /** The same leaf the other way round: round where it joins, pointed at the tip. A heart. */
  heart(x: number, y: number, angleDeg: number, length: number, width: number, lean = 0): this {
    const [tx, ty] = polar(x, y, angleDeg, length);
    return this.spoon(tx, ty, angleDeg + 180, length, width, -lean);
  }

  /**
   * A leaf made of leaflets that share a stalk: three for a strawberry or a bean, more for a
   * tomato. The middle leaflet is the longest. `fan` is the angle the leaflets open across.
   */
  sprig(x: number, y: number, angleDeg: number, size: number, fan = 100, leaflets = 3): this {
    for (let i = 0; i < leaflets; i++) {
      const off = leaflets === 1 ? 0 : (i / (leaflets - 1) - 0.5) * fan;
      const scale = 1 - Math.abs(off) / 260;
      this.spoon(x, y, angleDeg + off, size * scale, size * 0.52 * scale);
    }
    return this;
  }

  /**
   * A broad leaf with rounded lobes and a notch where its stalk joins: a courgette or a squash.
   * `(x, y)` is that join, and the leaf lies `size` across, mostly beyond it in the given direction.
   */
  palm(x: number, y: number, angleDeg: number, size: number, lobes = 5): this {
    const r = size / 2;
    const [cx, cy] = polar(x, y, angleDeg, r * 0.45);
    // Lobes fill the circle except for the notch behind the stalk.
    const span = 300;
    const step = span / lobes;
    const dip = r * 0.7;
    const handle = 2 * r - dip * Math.cos((step / 2) * RAD);
    const first = angleDeg + 180 + (360 - span) / 2;
    this.moveTo(x, y);
    for (let i = 0; i < lobes; i++) {
      const [hx, hy] = polar(cx, cy, first + step * (i + 0.5), handle);
      const [sx, sy] = i === lobes - 1 ? [x, y] : polar(cx, cy, first + step * (i + 1), dip);
      this.quadTo(hx, hy, sx, sy);
    }
    return this;
  }

  /**
   * A leaf pointed at both ends. `belly` is where along its length it is widest (0.5 is the
   * middle), and `lean` curls it to one side.
   */
  blade(
    x: number,
    y: number,
    angleDeg: number,
    length: number,
    width: number,
    lean = 0,
    belly = 0.5,
  ): this {
    const [tx, ty] = polar(x, y, angleDeg, length);
    const [mx, my] = polar(x, y, angleDeg, length * belly);
    const [sx, sy] = polar(0, 0, angleDeg + 90, width);
    const [lx, ly] = polar(0, 0, angleDeg + 90, lean);
    return this.moveTo(x, y)
      .quadTo(mx + sx + lx, my + sy + ly, tx, ty)
      .quadTo(mx - sx + lx, my - sy + ly, x, y);
  }

  /** A soft closed shape through `points` places around a centre, each pushed in or out a little. */
  blob(cx: number, cy: number, r: number, points: number, wobble: number, rand: Rng, turnDeg = 0) {
    const ring: Point[] = [];
    for (let i = 0; i < points; i++) {
      const angle = turnDeg + (360 / points) * (i + rand.around(0, 0.18));
      ring.push(polar(cx, cy, angle, r * (1 + rand.around(0, wobble))));
    }
    return this.smooth(ring);
  }

  /** A closed curve that passes smoothly between the given corners. */
  smooth(corners: readonly Point[]): this {
    const at = (i: number): Point => corners[i % corners.length] ?? [0, 0];
    const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const start = mid(at(0), at(1));
    this.moveTo(start[0], start[1]);
    for (let i = 1; i <= corners.length; i++) {
      const [cx, cy] = at(i);
      const [x, y] = mid(at(i), at(i + 1));
      this.quadTo(cx, cy, x, y);
    }
    return this;
  }

  /**
   * A frilled edge: `bumps` round scallops that reach `outer` and dip back to `inner`. With `rand`
   * each scallop differs a little.
   */
  frill(
    cx: number,
    cy: number,
    outer: number,
    inner: number,
    bumps: number,
    turnDeg = 0,
    rand?: Rng,
  ): this {
    const step = 360 / bumps;
    // The handle of each scallop sits beyond the edge, so that the curve's peak lands on `outer`.
    const handle = 2 * outer - inner * Math.cos((step / 2) * RAD);
    const [sx, sy] = polar(cx, cy, turnDeg, inner);
    this.moveTo(sx, sy);
    for (let i = 0; i < bumps; i++) {
      const reach = rand ? handle * (1 + rand.around(0, 0.1)) : handle;
      const [hx, hy] = polar(cx, cy, turnDeg + step * (i + 0.5), reach);
      const [x, y] = polar(cx, cy, turnDeg + step * (i + 1), inner);
      this.quadTo(hx, hy, x, y);
    }
    return this;
  }
}
