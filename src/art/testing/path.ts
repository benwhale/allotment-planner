/**
 * Reads SVG path data back into numbers, so that tests can measure a drawing. It understands only
 * what `Pen` writes: absolute M, L, Q, C and A, the relative `h` of a dot, and z.
 */
export type XY = readonly [number, number];

export interface Segment {
  letter: string;
  /** Every number of the command, as written. */
  values: number[];
  /** Where the command starts and where it leaves the pen. */
  start: XY;
  end: XY;
}

const SIZES: Record<string, number> = { M: 2, L: 2, Q: 4, C: 6, A: 7, h: 1, z: 0 };

export function segments(d: string): Segment[] {
  const found: Segment[] = [];
  let at: XY = [0, 0];
  let shapeStart = at;
  for (const [, letter = '', body = ''] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const values =
      body.trim() === ''
        ? []
        : body
            .trim()
            .split(/[\s,]+/)
            .map(Number);
    if (SIZES[letter] === undefined) throw new Error(`Unexpected path command "${letter}"`);
    if (values.length !== SIZES[letter]) {
      throw new Error(`"${letter}" takes ${SIZES[letter]} numbers, got ${values.length}`);
    }
    const start = at;
    if (letter === 'z') at = shapeStart;
    else if (letter === 'h') at = [at[0] + (values[0] ?? 0), at[1]];
    else at = [values.at(-2) ?? 0, values.at(-1) ?? 0];
    if (letter === 'M') shapeStart = at;
    found.push({ letter, values, start, end: at });
  }
  return found;
}

/** Points along an arc, from the SVG end-point form (SVG 2, appendix B.2.4). */
function alongArc(start: XY, values: number[], steps: number): XY[] {
  const [rx0 = 0, ry0 = 0, turnDeg = 0, large = 0, sweep = 0, x2 = 0, y2 = 0] = values;
  const [x1, y1] = start;
  const phi = (turnDeg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const [dx, dy] = [(x1 - x2) / 2, (y1 - y2) / 2];
  const [px, py] = [cos * dx + sin * dy, -sin * dx + cos * dy];
  const grow = Math.max(1, Math.sqrt(px ** 2 / rx0 ** 2 + py ** 2 / ry0 ** 2));
  const [rx, ry] = [rx0 * grow, ry0 * grow];
  const under = rx ** 2 * py ** 2 + ry ** 2 * px ** 2;
  const root = Math.sqrt(Math.max(0, (rx ** 2 * ry ** 2 - under) / under));
  const sign = large === sweep ? -1 : 1;
  const [qx, qy] = [(sign * root * rx * py) / ry, (-sign * root * ry * px) / rx];
  const [cx, cy] = [cos * qx - sin * qy + (x1 + x2) / 2, sin * qx + cos * qy + (y1 + y2) / 2];
  const from = Math.atan2((py - qy) / ry, (px - qx) / rx);
  let span = Math.atan2((-py - qy) / ry, (-px - qx) / rx) - from;
  if (sweep === 0 && span > 0) span -= Math.PI * 2;
  if (sweep === 1 && span < 0) span += Math.PI * 2;
  return Array.from({ length: steps }, (_, i) => {
    const t = from + (span * (i + 1)) / steps;
    return [
      cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin,
      cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos,
    ] as const;
  });
}

/** Points on the path itself: enough along every curve to measure how far it goes. */
export function outline(d: string, steps = 12): XY[] {
  const points: XY[] = [];
  for (const { letter, values, start, end } of segments(d)) {
    if (letter === 'A') {
      points.push(...alongArc(start, values, steps));
      continue;
    }
    if (letter !== 'Q' && letter !== 'C') {
      points.push(end);
      continue;
    }
    const controls: XY[] = [start];
    for (let i = 0; i < values.length; i += 2) controls.push([values[i] ?? 0, values[i + 1] ?? 0]);
    for (let step = 1; step <= steps; step++) {
      // De Casteljau: fold the control points together until one is left.
      let line = controls;
      while (line.length > 1) {
        line = line.slice(1).map((p, i) => {
          const q = line[i] ?? p;
          return [q[0] + (p[0] - q[0]) * (step / steps), q[1] + (p[1] - q[1]) * (step / steps)];
        });
      }
      points.push(line[0] ?? end);
    }
  }
  return points;
}

/** The furthest the path goes from the origin. */
export function reach(d: string): number {
  return Math.max(0, ...outline(d).map(([x, y]) => Math.hypot(x, y)));
}

/** The box round the path: left, top, right, bottom. */
export function bounds(d: string): [number, number, number, number] {
  const points = outline(d);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
