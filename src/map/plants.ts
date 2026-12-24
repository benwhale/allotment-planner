/**
 * Draws a planting as a handful of paths. A summer plot holds about a thousand plants, and an
 * element for each of them is more than a phone can make again whenever a date or a stage changes.
 * So the drawings of a planting are written one after another into one path for each paint, which is
 * the same picture (docs/03-architecture.md §6).
 */
import {
  type Art,
  drawGlyph,
  GLYPH_VARIANTS,
  type Layer,
  pathAttrs,
  splitArt,
  variantSeed,
  weightOf,
} from '../art';
import { rotatePoint, type Vec } from '../domain/geometry';
import type { PlantLook, PlantSpot } from './types';

type PathAttrs = Omit<ReturnType<typeof pathAttrs>, 'opacity'> & {
  fillOpacity?: number;
  strokeOpacity?: number;
};
/** The attributes of the paths of one planting, bottom one first. */
export interface PlantPaths {
  /** Ridges, mounds and covers. They are soil or lie flat on it, so they end where the soil does. */
  earth: readonly PathAttrs[];
  /** Shadows and then plants, which may reach over the edge of their bed. */
  plants: readonly PathAttrs[];
}

/** Plants differ a little in size, in steps, so that one written drawing serves many of them. */
const SIZES = [0.9, 1, 1.1] as const;
/** Neighbours that touch are painted in turns. In a dense cover more turns than this do not show. */
const MOST_TURNS = 4;
/** Leaves may meet this far before two plants count as touching. */
const TOUCH = 0.92;

// ── Writing a drawing so that it can be put down anywhere ────────────────────

const round = (value: number) => Math.round(value * 10) / 10;

/** Numbers as SVG reads them, without the spaces and zeros it can do without. */
function write(values: readonly number[]): string {
  let text = '';
  for (const value of values) {
    const digits = String(round(value)).replace(/^(-?)0\./, '$1.');
    text += text && !digits.startsWith('-') ? ` ${digits}` : digits;
  }
  return text;
}

/**
 * The same path measured from wherever the pen is when it starts, a little larger or smaller. It
 * knows every command that the art library writes, and stops at one that it does not know.
 */
export function relativePath(d: string, size = 1): string {
  let out = '';
  let at: Vec = { x: 0, y: 0 };
  let start = at;
  for (const [, letter = '', body = ''] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const values =
      body.trim() === ''
        ? []
        : body
            .trim()
            .split(/[\s,]+/)
            .map(Number);
    if (letter === 'z') {
      out += 'z';
      at = start;
      continue;
    }
    // A dot is a line of almost no length with round ends. Made any shorter it would be nothing.
    if (letter === 'h') {
      out += `h${write(values)}`;
      at = { x: round(at.x + (values[0] ?? 0)), y: at.y };
      continue;
    }
    if (!'MLQCA'.includes(letter)) throw new Error(`Unexpected path command "${letter}"`);
    const moves = letter === 'A' ? values.slice(5) : values;
    const steps = moves.map((v, i) => v * size - (i % 2 === 0 ? at.x : at.y));
    if (letter === 'A') {
      const [rx = 0, ry = 0, ...flags] = values;
      out += `a${write([rx * size, ry * size, ...flags.slice(0, 3), ...steps])}`;
    } else {
      out += letter.toLowerCase() + write(steps);
    }
    // From the place as it was written, so that roundings do not add up.
    at = { x: round(at.x + round(steps.at(-2) ?? 0)), y: round(at.y + round(steps.at(-1) ?? 0)) };
    if (letter === 'M') start = at;
  }
  return out;
}

/** How far a drawing reaches from its middle, close enough to tell whether two plants touch. */
function reachOf(layers: readonly Layer[]): number {
  let reach = 0;
  for (const { d, width = 0 } of layers) {
    for (const [, letter = '', body = ''] of d.matchAll(/([MLQC])([^A-Za-z]*)/g)) {
      const v = body.trim().split(/\s+/).map(Number);
      const [x = 0, y = 0] = v.slice(-2);
      reach = Math.max(reach, Math.hypot(x, y) + width / 2);
      // A curve comes about half way out to its handles.
      if (letter === 'Q' || letter === 'C') {
        const [hx = 0, hy = 0] = v;
        reach = Math.max(reach, Math.hypot((x + hx) / 2, (y + hy) / 2) + width / 2);
      }
    }
  }
  return reach;
}

const reaches = new Map<string, number>();

/**
 * How wide one plant is as it is drawn on this date, in centimetres. That can be far less than the
 * plant itself: a strawberry keeps its width in winter, and is drawn with a few small leaves. The
 * earth drawn up over potatoes does not count.
 */
export function drawnCm({ glyph, stage, spreadCm, plantCm, planned }: PlantLook): number {
  if (planned) return plantCm; // a ring round the room that it will need
  const key = `${glyph} ${stage} ${weightOf(spreadCm)}`;
  let reach = reaches.get(key);
  if (reach === undefined) {
    reach = reachOf(splitArt(drawGlyph(glyph, stage, spreadCm, 1)).standing.layers);
    reaches.set(key, reach);
  }
  return (reach / 50) * spreadCm;
}

const nearest = new WeakMap<readonly PlantSpot[], number>();

/** From each plant to the one beside it, at the least. A plant by itself has no such distance. */
function nearestCm(positions: readonly PlantSpot[]): number {
  let least = nearest.get(positions);
  if (least === undefined) {
    least = Number.POSITIVE_INFINITY;
    // In order along the longer way, each plant has to be compared with only a few before it.
    const lengthOf = (way: 'x' | 'y') => {
      const at = positions.map((p) => p[way]);
      return Math.max(...at) - Math.min(...at);
    };
    const way = lengthOf('x') > lengthOf('y') ? 'x' : 'y';
    const inOrder = [...positions].sort((a, b) => a[way] - b[way]);
    for (const [i, p] of inOrder.entries()) {
      for (let j = i - 1; j >= 0; j--) {
        const q = inOrder[j] as PlantSpot;
        if (p[way] - q[way] >= least) break;
        least = Math.min(least, Math.hypot(p.x - q.x, p.y - q.y));
      }
    }
    nearest.set(positions, least);
  }
  return least;
}

/**
 * How wide the ring is round the place of a plant that is still to come. Leaves may meet, but rings
 * that crossed each other could not be read. What will be scattered has no places, and no rings.
 */
export const ringCm = ({ positions, plantCm }: Pick<PlantLook, 'positions' | 'plantCm'>): number =>
  positions.some((p) => p.row === undefined) ? 0 : Math.min(plantCm, nearestCm(positions) * 0.94);

// ── Putting many drawings into a few paths ───────────────────────────────────

/** One paint, in its place among the others, and the path that collects what is painted with it. */
interface Slot {
  key: string;
  layer: Layer;
  art: Art;
  parts: string[];
}

const paintKey = ({ fill, stroke, width, dash, alpha }: Layer) =>
  [fill, stroke, width, dash, alpha].join();

/**
 * One list of paints for all variants, in which each finds its own layers in order: variants of a
 * glyph can differ in how many layers they have. Gives, for each variant, the slot of each layer.
 */
function shareSlots(arts: readonly Art[]): { slots: Slot[]; places: Slot[][] } {
  const slots: Slot[] = [];
  const places = arts.map((art) => {
    let from = 0;
    return art.layers.map((layer) => {
      const key = paintKey(layer);
      let at = slots.findIndex((s, i) => i >= from && s.key === key);
      if (at < 0) {
        at = from;
        slots.splice(at, 0, { key, layer, art, parts: [] });
      }
      from = at + 1;
      return slots[at] as Slot;
    });
  });
  return { slots, places };
}

function pathsOf(slots: readonly Slot[]): PathAttrs[] {
  return slots
    .filter((s) => s.parts.length > 0)
    .map(({ layer, art, parts }) => {
      const { opacity, ...attrs } = pathAttrs(layer, art);
      // Both look the same on a path with one paint, but `opacity` makes the browser set the path
      // aside first and lay it over the picture afterwards, which costs far more.
      const seeThrough =
        opacity === undefined
          ? {}
          : layer.fill
            ? { fillOpacity: opacity }
            : { strokeOpacity: opacity };
      return { ...attrs, ...seeThrough, d: parts.join('') };
    });
}

/**
 * Turns for painting: plants that touch get different ones, so that a plant lies wholly over or
 * wholly under its neighbour, as if each had been painted by itself.
 */
export function turnsFor(places: readonly Vec[], touch: number): number[] {
  const cells = new Map<string, number[]>();
  const turns: number[] = [];
  places.forEach((p, i) => {
    const [cx, cy] = [Math.floor(p.x / touch), Math.floor(p.y / touch)];
    const used = new Set<number>();
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        for (const j of cells.get(`${cx + dx} ${cy + dy}`) ?? []) {
          const q = places[j] as Vec;
          if (Math.hypot(p.x - q.x, p.y - q.y) < touch) used.add(turns[j] as number);
        }
      }
    }
    let turn = 0;
    while (used.has(turn)) turn++;
    turns.push(turn < MOST_TURNS ? turn : i % MOST_TURNS);
    const own = `${cx} ${cy}`;
    cells.set(own, [...(cells.get(own) ?? []), i]);
  });
  return turns;
}

type Part = 'earth' | 'shade' | 'standing';
const isShade = ({ fill, stroke }: Layer) => (fill ?? stroke) === 'shadow';

/**
 * The paths of a planting, in hundredths of a plant's full width, measured from the corner of its
 * bed. `turnDeg` is how far the bed lies turned on the screen: it moves the plants, but each stays
 * upright, because its shadow and its lit side belong to the one sun.
 */
function compile(look: PlantLook, turnDeg: number, choose: (n: number) => number): PlantPaths {
  const { glyph, stage, spreadCm, seed, colour, positions } = look;
  const variantOf = (n: number) => Math.floor(choose(n * 2 + 1) * GLYPH_VARIANTS);
  // Most plantings have only a few plants, so a drawing is made and written when a plant needs it.
  const variants = [...new Set(positions.map((_, n) => variantOf(n)))];
  const arts = variants.map((variant) => {
    const drawing = drawGlyph(glyph, stage, spreadCm, variantSeed(seed, variant), colour);
    const { ground, standing } = splitArt(drawing);
    const only = (keep: (layer: Layer) => boolean): Art => ({
      ...ground,
      layers: ground.layers.filter(keep),
    });
    return { earth: only((layer) => !isShade(layer)), shade: only(isShade), standing };
  });
  const known = new Map<string, string[]>();
  /** The layers of a drawing in one of the sizes, ready to be put down. */
  const written = (part: Part, art: number, size: number): string[] => {
    const key = `${part} ${art} ${size}`;
    const layers =
      known.get(key) ??
      (arts[art]?.[part].layers ?? []).map(({ d }) => relativePath(d, SIZES[size]));
    known.set(key, layers);
    return layers;
  };

  const plants = positions.map((p, n) => {
    const { x, y } = rotatePoint(p, { x: 0, y: 0 }, turnDeg);
    return {
      x: (x / spreadCm) * 100,
      y: (y / spreadCm) * 100,
      size: Math.floor(choose(n * 2) * SIZES.length),
      art: variants.indexOf(variantOf(n)),
    };
  });

  const paint = (part: Part, which: readonly number[]): PathAttrs[] => {
    const { slots, places } = shareSlots(arts.map((a) => a[part]));
    for (const n of which) {
      const { x, y, size, art } = plants[n] as (typeof plants)[number];
      const from = `M${write([x, y])}`;
      written(part, art, size).forEach((d, i) => {
        places[art]?.[i]?.parts.push(from + d);
      });
    }
    return pathsOf(slots);
  };

  const all = plants.map((_, n) => n);
  const reach = Math.max(...arts.map((a) => reachOf(a.standing.layers)), 1);
  const turns = turnsFor(plants, reach * 2 * TOUCH);
  const rounds = [...new Set(turns)].sort((a, b) => a - b);
  return {
    earth: paint('earth', all),
    plants: [
      ...paint('shade', all),
      ...rounds.flatMap((round) =>
        paint(
          'standing',
          all.filter((n) => turns[n] === round),
        ),
      ),
    ],
  };
}

// ── Keeping what was compiled ────────────────────────────────────────────────

/** Enough for a year of a full plot to be scrubbed back and forth. */
const KEEP = 300;
const kept = new Map<string, PlantPaths>();
const listIds = new WeakMap<object, number>();
let lists = 0;

/** The paths of a planting. They are kept, because dates and beds change more than plantings do. */
export function plantPaths(
  look: PlantLook,
  turnDeg: number,
  choose: (n: number) => number,
): PlantPaths {
  let list = listIds.get(look.positions);
  if (list === undefined) {
    list = lists++;
    listIds.set(look.positions, list);
  }
  const { glyph, stage, spreadCm, seed, colour } = look;
  const key = [list, glyph, stage, spreadCm, seed, colour, turnDeg].join();
  const before = kept.get(key);
  if (before) {
    kept.delete(key); // to the end of the line
    kept.set(key, before);
    return before;
  }
  const made = compile(look, turnDeg, choose);
  if (kept.size >= KEEP) kept.delete(kept.keys().next().value as string);
  kept.set(key, made);
  return made;
}
