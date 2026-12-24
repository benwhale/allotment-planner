/**
 * Built things, seen from above and drawn to scale in centimetres (docs/02-design.md §5.2): flat
 * fills, square corners and the ink key line. A drawing is centred on its footprint and turns with
 * it; `placingOf(shape)` says where it goes. None casts a shadow of its own, because the map casts
 * one flat shadow for everything that stands on the plot.
 */
import type { Structure } from '../../domain/types';
import type { Art } from '../core/art';
import { hatch } from '../core/light';
import { polar } from '../core/pen';
import { type Form, placingOf, Sketch } from '../core/sketch';
import type { Paint } from '../style';

export type StructureKind = Structure['kind'];

export interface StructureLook {
  kind: StructureKind;
  shape: Structure['shape'];
  /** A water butt's level is drawn from this. */
  butt?: Pick<NonNullable<Structure['butt']>, 'capacityL' | 'levelL'>;
}

/** Beds can lie inside these, so they are drawn as a frame with nothing filled in. */
export const WALK_IN_KINDS: readonly StructureKind[] = [
  'greenhouse',
  'polytunnel',
  'coldframe',
  'fruitcage',
];

/** How full a butt is, from 0 to 1, or nothing when that is not known. */
export function buttLevel(butt: StructureLook['butt']): number | undefined {
  if (!butt || butt.capacityL <= 0) return undefined;
  return Math.min(1, Math.max(0, butt.levelL / butt.capacityL));
}

const PLAIN: Record<StructureKind, Paint> = {
  shed: 'slate',
  greenhouse: 'glass',
  polytunnel: 'glass',
  coldframe: 'glass',
  compost: 'timber',
  waterbutt: 'leafDeep',
  tap: 'water',
  fruitcage: 'plate',
  bench: 'timber',
  gate: 'timber',
  stump: 'woodLight',
  other: 'paving',
};

type Draw = (s: Sketch, look: StructureLook, mapTurnDeg: number) => void;

/** A roof with a ridge along it: the pitch towards the sun is the paler one. */
const shed: Draw = (s) => {
  const { long, short, sunSide } = s.lie;
  s.fill('slateDeep', (p) => s.trace(p));
  s.fill('slate', (p) => s.slab(p, 0, (sunSide * short) / 4, long, short / 2));
  // The laps of the roofing felt.
  s.stroke('slateDeep', 'hair', (p) =>
    s.run(p, -long / 2, (sunSide * short) / 4, long / 2, (sunSide * short) / 4),
  );
  s.stroke('slate', 'hair', (p) =>
    s.run(p, -long / 2, (-sunSide * short) / 4, long / 2, (-sunSide * short) / 4),
  );
  s.key((p) => {
    s.trace(p);
    s.run(p, -long / 2, 0, long / 2, 0);
  });
};

/** Glazing bars in the plate colour, with a ridge. What grows inside shows between them. */
const greenhouse: Draw = (s) => {
  const { long, short } = s.lie;
  const bays = Math.max(2, Math.round(long / 62));
  s.stroke('plate', 'fine', (p) => {
    for (let i = 1; i < bays; i++) {
      const along = -long / 2 + (long / bays) * i;
      s.run(p, along, -short / 2, along, short / 2);
    }
    s.run(p, -long / 2, -short / 4, long / 2, -short / 4);
    s.run(p, -long / 2, short / 4, long / 2, short / 4);
  });
  s.stroke('plate', 'light', (p) => s.trace(p, -2));
  s.key((p) => {
    s.trace(p);
    s.run(p, -long / 2, 0, long / 2, 0);
  });
};

/** Hoops across, and the light along the crown of the plastic. */
const polytunnel: Draw = (s) => {
  const { long, short, sunSide } = s.lie;
  const hoops = Math.max(2, Math.round(long / 150));
  s.stroke('plate', 'light', (p) => {
    for (let i = 0; i <= hoops; i++) {
      const along = -long / 2 + 3 + ((long - 6) / hoops) * i;
      s.run(p, along, -short / 2, along, short / 2);
    }
  });
  s.dashed('plate', 'fine', 'stitch', (p) =>
    s.run(p, -long / 2, (sunSide * short) / 6, long / 2, (sunSide * short) / 6),
  );
  s.stroke('plate', 'light', (p) => s.trace(p, -2));
  s.key((p) => s.trace(p));
};

/**
 * A frame with glass lights: its bars and the glint on each pane, with nothing filled in, because
 * a cold frame stands over a bed and what grows in it has to show.
 */
const coldframe: Draw = (s) => {
  const { long, short } = s.lie;
  const lights = Math.max(1, Math.round(long / 65));
  const wide = long / lights;
  const panes = (draw: (along: number) => void) => {
    for (let i = 0; i < lights; i++) draw(-long / 2 + wide * (i + 0.5));
  };
  s.stroke('plate', 'fine', (p) => {
    for (let i = 1; i < lights; i++) {
      s.run(p, -long / 2 + wide * i, -short / 2, -long / 2 + wide * i, short / 2);
    }
    panes((along) => {
      const reach = Math.min(wide, short) * 0.22;
      s.run(p, along - reach, reach * 0.6, along + reach * 0.4, -reach * 0.8);
      s.run(p, along - reach * 0.2, reach * 0.8, along + reach, -reach * 0.4);
    });
  });
  s.stroke('plate', 'light', (p) => s.trace(p, -2));
  s.key((p) => s.trace(p));
};

/** Slatted bays in a row: the first is fresh, with straw and greens on top, and the rest dark. */
const compost: Draw = (s) => {
  const { long, short } = s.lie;
  const wall = Math.min(7, short / 6);
  const bays = Math.max(1, Math.round(long / short));
  const wide = (long - wall) / bays;
  const middle = (i: number) => -long / 2 + wall / 2 + wide * (i + 0.5);
  const heaps = (draw: (along: number, i: number) => void) => {
    for (let i = 0; i < bays; i++) draw(middle(i), i);
  };
  const inside = (p: Parameters<Sketch['slab']>[0], along: number) =>
    s.slab(p, along, 0, wide - wall, short - wall * 2);
  const strewn = (i: number, count: number) =>
    Array.from({ length: count }, () => ({
      along: middle(i) + s.rand.around(0, (wide - wall) * 0.36),
      across: s.rand.around(0, (short - wall * 2) * 0.36),
      turn: s.rand.range(0, 180),
    }));
  s.fill('timber', (p) => s.trace(p));
  s.fill('earthDeep', (p) => heaps((along) => inside(p, along)));
  const [straw, crumbs] = [strewn(0, 7), Array.from({ length: bays }, (_, i) => strewn(i, 5))];
  s.stroke('earth', 'light', (p) => {
    for (const at of crumbs.slice(1).flat()) {
      const [x, y] = s.lie.at(at.along, at.across);
      p.dot(x, y);
    }
  });
  s.stroke('straw', 'fine', (p) => {
    for (const at of straw) {
      const [x, y] = s.lie.at(at.along, at.across);
      const [ax, ay] = polar(x, y, at.turn, -4);
      const [bx, by] = polar(x, y, at.turn, 4);
      p.line(ax, ay, bx, by);
    }
  });
  s.stroke('leafBright', 'light', (p) => {
    for (const at of crumbs[0]?.slice(0, 3) ?? []) {
      const [x, y] = s.lie.at(at.along, at.across);
      p.dot(x, y);
    }
  });
  s.key((p) => {
    s.trace(p);
    heaps((along) => inside(p, along));
  });
};

/**
 * A lidded butt. The ring round its lid is the gauge: it fills clockwise from the top of the
 * screen as the butt does, so the level is read from how far the blue goes, not from its colour.
 */
const waterbutt: Draw = (s, look, mapTurnDeg) => {
  const level = buttLevel(look.butt);
  if (s.form.kind !== 'round') {
    // A tank: the gauge is a bar along its middle, filling from the left.
    const { long, short } = s.lie;
    const bar = long * 0.7;
    s.fill('leafDeep', (p) => s.trace(p));
    if (level !== undefined) {
      s.fill('plate', (p) => s.slab(p, 0, 0, bar, short * 0.24));
      if (level > 0) {
        s.fill('water', (p) => s.slab(p, (-bar * (1 - level)) / 2, 0, bar * level, short * 0.24));
      }
    }
    s.key((p) => {
      s.trace(p);
      if (level !== undefined) s.slab(p, 0, 0, bar, short * 0.24);
    });
    return;
  }
  const r = s.form.w / 2;
  const top = -90 - mapTurnDeg;
  s.fill('leafDeep', (p) => p.circle(0, 0, r));
  if (level !== undefined) {
    s.fill('plate', (p) => p.circle(0, 0, r * 0.8));
    if (level >= 0.995) s.fill('water', (p) => p.circle(0, 0, r * 0.8));
    else if (level > 0.005) {
      s.fill('water', (p) => p.sector(0, 0, r * 0.8, top, top + level * 360));
    }
  }
  s.fill('sageDeep', (p) => p.circle(0, 0, r * 0.52));
  s.fill('pitch', (p) => p.circle(0, 0, r * 0.14));
  s.key((p) => {
    p.circle(0, 0, r);
    if (level !== undefined) p.circle(0, 0, r * 0.8);
    p.circle(0, 0, r * 0.52);
  });
};

/** A net over a frame: posts, and an open mesh that lets the bushes show. */
const fruitcage: Draw = (s) => {
  const { w, h } = s.form;
  const pitch = Math.max(18, Math.min(w, h) / 9);
  s.stroke('plate', 'hair', (p) => {
    for (const rising of [true, false]) {
      for (const [[x1, y1], [x2, y2]] of hatch(w, h, pitch, rising)) p.line(x1, y1, x2, y2);
    }
  });
  s.stroke('plate', 'light', (p) => s.trace(p, -2));
  s.stroke('key', 'bold', (p) => {
    for (const side of [-1, 1]) {
      const posts = Math.max(1, Math.round(s.lie.long / 200));
      for (let i = 0; i <= posts; i++) {
        const [x, y] = s.lie.at(
          -s.lie.long / 2 + (s.lie.long / posts) * i,
          (side * s.lie.short) / 2,
        );
        p.dot(x, y);
      }
    }
  });
  s.key((p) => s.trace(p));
};

/** The cut top of a stump: bark, pale wood and its rings. It was alive, so it has no key line. */
const stump: Draw = (s) => {
  const r = Math.min(s.form.w, s.form.h) / 2;
  s.fill('woodDeep', (p) => p.frill(0, 0, r, r * 0.9, 9, s.rand.range(0, 40), s.rand));
  s.fill('woodLight', (p) => p.circle(0, 0, r * 0.78));
  s.stroke('timber', 'hair', (p) => {
    p.circle(0, 0, r * 0.52);
    p.circle(0, 0, r * 0.26);
    const turn = s.rand.range(0, 360);
    const [ax, ay] = polar(0, 0, turn, r * 0.3);
    const [bx, by] = polar(0, 0, turn, r * 0.74);
    p.line(ax, ay, bx, by);
  });
};

/** A standpipe from above: water blue, with the cross of its handle. */
const tap: Draw = (s) => {
  const r = Math.min(s.form.w, s.form.h) / 2;
  s.fill('water', (p) => s.trace(p));
  s.stroke('plate', r < 9 ? 'hair' : 'fine', (p) => {
    p.line(-r * 0.5, 0, r * 0.5, 0);
    p.line(0, -r * 0.5, 0, r * 0.5);
  });
  s.key((p) => s.trace(p));
};

const bench: Draw = (s) => {
  const { long, short } = s.lie;
  s.fill('timber', (p) => s.trace(p));
  s.stroke('woodDeep', 'hair', (p) => {
    for (const across of [-short / 6, short / 6]) s.run(p, -long / 2, across, long / 2, across);
  });
  s.key((p) => s.trace(p));
};

const gate: Draw = (s) => {
  const { long } = s.lie;
  s.fill('timber', (p) => s.trace(p));
  s.key((p) => s.trace(p));
  s.stroke('key', 'bold', (p) => {
    for (const end of [-1, 1]) {
      const [x, y] = s.lie.at((end * long) / 2, 0);
      p.dot(x, y);
    }
  });
};

const DRAW: Partial<Record<StructureKind, Draw>> = {
  shed,
  greenhouse,
  polytunnel,
  coldframe,
  compost,
  waterbutt,
  fruitcage,
  stump,
  tap,
  bench,
  gate,
};

/** These are drawn for a circle or a rectangle. Every other one needs a rectangle. */
const ANY_FORM: readonly StructureKind[] = ['waterbutt', 'stump', 'tap'];

function fits(kind: StructureKind, form: Form): boolean {
  if (form.kind === 'rect') return true;
  return form.kind === 'round' && ANY_FORM.includes(kind);
}

/**
 * The drawing of a structure, centred on its footprint. `mapTurnDeg` is how far the map itself is
 * turned: with the shape's own rotation it decides which pitch of a roof faces the sun, and it
 * keeps a butt's gauge starting at the top of the screen. `seed` varies the small marks.
 *
 * A footprint that the kind has no drawing for (a shed drawn as a polygon, say) gets a plain
 * fill and the key line, so that it is still a built thing of the right colour.
 */
export function drawStructure(look: StructureLook, mapTurnDeg = 0, seed = 1): Art {
  const { form, rotationDeg } = placingOf(look.shape);
  const s = new Sketch(form, rotationDeg + mapTurnDeg, seed, look.kind);
  const draw = DRAW[look.kind];
  if (draw && fits(look.kind, form)) draw(s, look, mapTurnDeg);
  else {
    if (!WALK_IN_KINDS.includes(look.kind)) s.fill(PLAIN[look.kind], (p) => s.trace(p));
    s.key((p) => s.trace(p));
  }
  return s.art();
}
