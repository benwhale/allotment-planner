/**
 * What holds a crop up, seen from above and drawn to scale in centimetres: canes, nets, posts and
 * wires. A drawing is centred on one piece, with its length along x, and turns with it. It lies over
 * the plants, so it is lines with nothing filled in, each a pale one on a dark one that is a little
 * wider, which shows on every soil and on leaves. Its shadow is that of something tall and thin.
 */
import type { Support } from '../../domain/types';
import type { Art } from '../core/art';
import type { Pen } from '../core/pen';
import { Sketch } from '../core/sketch';
import { DASH, type Paint, type StrokeName } from '../style';

export type SupportKind = Exclude<Support, 'none' | 'existing'>;

interface Place {
  x: number;
  y: number;
}

/** One piece of it, as `supportPieces` in domain/spacing gives it. */
export interface SupportForm {
  lengthCm: number;
  widthCm: number;
  /** Where its canes, posts or stakes stand, from its middle. */
  feet: readonly Place[];
}

/** Room round a piece for what sticks out of it. */
const MARGIN_CM = 20;
/** How far the shadow of something as tall as a person falls here, and of something half as tall. */
const TALL_CM = 34;
const LOW_CM = 16;
/** Canes stick out this far past where they are tied. */
const PAST_TIE_CM = 9;
/** Canes on both sides that lean towards the same place have to be this close along the row. */
const SAME_CM = 1;

type Draw = (s: Sketch, form: SupportForm) => void;

function lines(
  s: Sketch,
  [dark, darkWidth]: [Paint, StrokeName],
  [pale, paleWidth]: [Paint, StrokeName],
  draw: (pen: Pen) => void,
) {
  s.stroke(dark, darkWidth, draw);
  s.stroke(pale, paleWidth, draw);
}
const canes = (s: Sketch, draw: (pen: Pen) => void) =>
  lines(s, ['woodDeep', 'light'], ['strawLight', 'fine'], draw);
const rope = (s: Sketch, draw: (pen: Pen) => void) =>
  lines(s, ['earthDeep', 'fine'], ['cream', 'hair'], draw);
/** Seen from above, what stands upright is no more than its top. */
const tops = (s: Sketch, feet: readonly Place[]) =>
  lines(s, ['woodDeep', 'bold'], ['strawLight', 'light'], (p) => dots(p, feet));

const dots = (p: Pen, feet: readonly Place[]) => {
  for (const { x, y } of feet) p.dot(x, y);
};

/** The shadows of upright things: long and thin. */
const standing = (s: Sketch, feet: readonly Place[], reach: number) =>
  s.stroke(
    'shadow',
    'light',
    (p) => {
      for (const { x, y } of feet) p.line(x, y, x + s.light.x * reach, y + s.light.y * reach);
    },
    'soft',
  );

/** From the left end of each row to its right end. */
function rowsOf(feet: readonly Place[]): { y: number; from: number; to: number }[] {
  const rows = new Map<number, { y: number; from: number; to: number }>();
  for (const { x, y } of feet) {
    const row = rows.get(Math.round(y));
    if (!row) rows.set(Math.round(y), { y, from: x, to: x });
    else {
      row.from = Math.min(row.from, x);
      row.to = Math.max(row.to, x);
    }
  }
  return [...rows.values()];
}

/** Canes that meet over the middle, tied where they cross. */
const wigwam: Draw = (s, { feet }) => {
  const [sx, sy] = [s.light.x * TALL_CM, s.light.y * TALL_CM];
  s.stroke(
    'shadow',
    'light',
    (p) => {
      for (const { x, y } of feet) p.line(x, y, sx, sy);
    },
    'soft',
  );
  canes(s, (p) => {
    for (const { x, y } of feet) {
      const past = PAST_TIE_CM / Math.max(1, Math.hypot(x, y));
      p.line(x, y, -x * past, -y * past);
    }
  });
  lines(s, ['earthDeep', 'bold'], ['cream', 'light'], (p) => p.dot(0, 0));
};

/** Two rows that lean on each other, with a cane along the top where they cross. */
const doubleRow: Draw = (s, form) => {
  const { feet, lengthCm, widthCm } = form;
  const [sx, sy] = [s.light.x * TALL_CM, s.light.y * TALL_CM];
  if (widthCm > SAME_CM) {
    s.stroke(
      'shadow',
      'light',
      (p) => {
        for (const { x, y } of feet) p.line(x, y, x + sx, sy);
      },
      'soft',
    );
    canes(s, (p) => {
      for (const { x, y } of feet) p.line(x, y, x, -Math.sign(y) * PAST_TIE_CM);
    });
  } else {
    standing(s, feet, TALL_CM);
    tops(s, feet);
  }
  const reach = lengthCm / 2 + PAST_TIE_CM;
  canes(s, (p) => p.line(-reach, 0, reach, 0));
};

/** Hoops from side to side, and rails along them. */
const arch: Draw = (s, form) => {
  const { feet, lengthCm, widthCm } = form;
  const [half, side] = [lengthCm / 2, widthCm / 2];
  const hoops = [...new Set(feet.map(({ x }) => Math.round(x)))];
  const rails = widthCm > SAME_CM ? [-side, -side / 2, 0, side / 2, side] : [0];
  const frame = (p: Pen, dx = 0, dy = 0) => {
    for (const x of hoops) p.line(x + dx, -side + dy, x + dx, side + dy);
    for (const y of rails) p.line(-half + dx, y + dy, half + dx, y + dy);
  };
  s.stroke('shadow', 'light', (p) => frame(p, s.light.x * 12, s.light.y * 12), 'soft');
  lines(s, ['slateDeep', 'light'], ['stoneLight', 'hair'], frame);
};

/** From above a net is a line, so its meshes are shown as crosses along it. */
const MESH_CM = 10;
const net: Draw = (s, { feet, lengthCm }) => {
  const half = lengthCm / 2;
  const count = Math.max(2, Math.round(lengthCm / MESH_CM));
  const wide = lengthCm / count;
  s.stroke(
    'shadow',
    'heavy',
    (p) => p.line(-half + s.light.x * 9, s.light.y * 9, half + s.light.x * 9, s.light.y * 9),
    'ghost',
  );
  rope(s, (p) => {
    for (const up of [1, -1]) {
      for (let i = 0; i < count; i++) {
        const [x, y] = [-half + i * wide, (i % 2 === 0 ? up : -up) * 4];
        p.line(x, y, x + wide, -y);
      }
    }
  });
  tops(s, feet);
};

/** Twigs with side shoots, each leaning its own way. */
const sticks: Draw = (s, { feet }) => {
  const twigs = feet.map(({ x, y }, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    return { x, y, side, lean: s.rand.around(0, 5), long: s.rand.range(10, 14) };
  });
  standing(s, feet, LOW_CM);
  lines(s, ['woodDeep', 'light'], ['woodLight', 'hair'], (p) => {
    for (const { x, y, side, lean, long } of twigs) {
      const [tx, ty] = [x + lean, y - side * long];
      p.line(x - lean / 2, y + side * long * 0.6, tx, ty);
      p.line(x, y, x + 7, y - side * long * 0.6);
      p.line(x, y, x - 6, y - side * long * 0.4);
    }
  });
};

const uprights: Draw = (s, { feet }) => {
  standing(s, feet, TALL_CM);
  tops(s, feet);
};

/** A wire overhead along each row, with the knot of a string over every plant. */
const strings: Draw = (s, { feet }) => {
  lines(s, ['slateDeep', 'fine'], ['stoneLight', 'hair'], (p) => {
    for (const { y, from, to } of rowsOf(feet)) p.line(from - 12, y, to + 12, y);
  });
  lines(s, ['earthDeep', 'mid'], ['cream', 'fine'], (p) => dots(p, feet));
};

/** Two hoops round each plant, on legs. */
const cage: Draw = (s, { feet }) => {
  const apart = feet.flatMap((a, i) =>
    feet.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)),
  );
  const r = Math.max(10, Math.min(22, Math.min(...apart, 60) * 0.4));
  lines(s, ['slateDeep', 'light'], ['stoneLight', 'hair'], (p) => {
    for (const { x, y } of feet) {
      p.circle(x, y, r);
      p.circle(x, y, r * 0.55);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        p.line(x + dx * r * 0.55, y + dy * r * 0.55, x + dx * r, y + dy * r);
      }
    }
  });
};

/** String round all of them, from stake to stake. */
const stakes: Draw = (s, { feet, lengthCm, widthCm }) => {
  standing(s, feet, LOW_CM);
  const [x, y] = [lengthCm / 2, widthCm / 2];
  rope(s, (p) => {
    p.polygon([
      [-x, -y],
      [x, -y],
      [x, y],
      [-x, y],
    ]);
  });
  tops(s, feet);
};

/** A wire on either side of the posts. */
const wires: Draw = (s, { feet, lengthCm }) => {
  const half = lengthCm / 2;
  standing(s, feet, TALL_CM);
  lines(s, ['slateDeep', 'fine'], ['stoneLight', 'hair'], (p) => {
    for (const y of [-4, 4]) p.line(-half, y, half, y);
  });
  lines(s, ['woodDeep', 'heavy'], ['woodLight', 'mid'], (p) => dots(p, feet));
};

const DRAW: Record<SupportKind, Draw> = {
  wigwam,
  'double-row': doubleRow,
  arch,
  net,
  sticks,
  canes: uprights,
  strings,
  cage,
  'stakes-and-string': stakes,
  wires,
};

/**
 * The drawing of one piece, centred on it. `turnDeg` is how far it will be turned in all, by its
 * rows, its bed and the map, so that its shadow falls as every other. What is only planned is dashed.
 */
export function drawSupport(
  kind: SupportKind,
  form: SupportForm,
  { turnDeg = 0, seed = 1, isPlanned = false } = {},
): Art {
  const [w, h] = [form.lengthCm + 2 * MARGIN_CM, form.widthCm + 2 * MARGIN_CM];
  const s = new Sketch({ w, h, kind: 'rect' }, turnDeg, seed, kind);
  DRAW[kind](s, form);
  const art = s.art();
  if (!isPlanned) return art;
  const layers = art.layers
    .filter(({ stroke }) => stroke !== 'shadow')
    .map((layer) => ({ ...layer, dash: DASH.stitch }));
  return { ...art, layers };
}
