/** Where on the plot a water butt should stand: near the beds that need the most water. */
import { areaM2, contains, distanceToShape, outline, type Vec } from '../geometry';
import { type BedInfluences, influenceOn, NO_INFLUENCES, towards } from '../influences';
import type { Area, Bed, ClimateStats, Plot, Shape, Structure, Tree } from '../types';
import { COVER_DRYING } from './column';
import { blocksRain } from './surface';

export interface Spot {
  /** Its middle, and the room it takes. */
  at: Vec;
  radiusCm: number;
  /** One way to the edge of a bed, averaged over the beds by how much water they need. */
  walkM: number;
  nearestBedId: string;
  /** On the north side of its roof, where the water keeps cool and grows less green. */
  isShaded: boolean;
  /** Only when it takes room to get past something, and leaves too little for a wheelbarrow. */
  narrows?: { pastId: string; fromCm: number; toCm: number };
}

export interface Grounds {
  plot: Pick<Plot, 'widthCm' | 'heightCm' | 'boundary' | 'northBearingDeg'>;
  beds: Bed[];
  structures: Structure[];
  areas: Area[];
  trees: Tree[];
}

/** Lowland England, until the history of the plot's own weather is in. Summer is May to August. */
const USUAL = { yearRainMm: 760, summerRainMm: 240, summerEt0Mm: 380 };
export type UsualWeather = typeof USUAL;

/** Rain never comes evenly. Even in a wet summer a bed needs this share of what it loses. */
const LEAST_WATERING = 0.2;

const GAP_CM = 5;
const TRUNK_CM = 20;
/** For a person with a wheelbarrow to get past. */
const PASSAGE_CM = 60;
/** Paths between beds are often 40 cm wide. Nobody walks through less than this. */
const PATH_CM = 30;
/** What counts besides the walk, in metres of it. Half of a passage counts as half of it. */
const WORTH_M = { shade: 0.5, passage: 3 };

export function usualWeather(normals: ClimateStats['normals']): UsualWeather {
  if (!normals) return USUAL;
  const total = (months: number[]) => months.reduce((a, b) => a + b, 0);
  return {
    yearRainMm: total(normals.rainMm),
    summerRainMm: total(normals.rainMm.slice(4, 8)),
    summerEt0Mm: total(normals.et0Mm.slice(4, 8)),
  };
}

/** The beds that get watered, and how much each has to be given in an ordinary summer. */
export type Thirst = readonly { bed: Bed; litres: number }[];

/**
 * A butt stays for years while the crops move round, so this goes by what stays: the size of a bed,
 * the trees that drink from it, and a roof that keeps the rain off.
 */
export function thirstOf(
  beds: Bed[],
  influences: ReadonlyMap<string, BedInfluences> = new Map(),
  { summerRainMm, summerEt0Mm }: UsualWeather = USUAL,
): Thirst {
  return beds
    .filter((bed) => bed.use !== 'fallow')
    .map((bed) => {
      const around = influences.get(bed.id) ?? NO_INFLUENCES;
      const { uptakePerEt0, rainLostFrac } = influenceOn(around, '2000-07-15');
      const cover = around.roof && around.roof.frac > 0.5 ? around.roof.cover : bed.cover;
      const lossMm = summerEt0Mm * (COVER_DRYING[cover] + uptakePerEt0);
      const rainMm = blocksRain(cover) ? 0 : summerRainMm * (1 - rainLostFrac);
      const neededMm = Math.max(lossMm * LEAST_WATERING, lossMm - rainMm);
      return { bed, litres: neededMm * areaM2(bed.shape) };
    });
}

/** The walk from a place to the beds. Null when there is no bed to walk to. */
export function walkFrom(p: Vec, thirst: Thirst): Pick<Spot, 'walkM' | 'nearestBedId'> | null {
  let total = 0;
  let far = 0;
  let nearest: { id: string; cm: number } | null = null;
  for (const { bed, litres } of thirst) {
    const cm = distanceToShape(bed.shape, p);
    total += litres;
    far += litres * cm;
    if (!nearest || cm < nearest.cm) nearest = { id: bed.id, cm };
  }
  return nearest && { walkM: far / total / 100, nearestBedId: nearest.id };
}

/** A place against a wall of something, and which way that wall faces. */
interface Place {
  at: Vec;
  facing: Vec;
  against: Shape;
}

/**
 * The best place at the foot of a downpipe, which is at one end or the other of a wall. With
 * `mustPass`, the best of those that leave room to get past.
 */
export function spotByRoof(
  roof: Structure,
  radiusCm: number,
  grounds: Grounds,
  thirst: Thirst,
  { mustPass = false } = {},
): Spot | undefined {
  const places = along(roof.shape, radiusCm, (length) =>
    length < radiusCm * 2 ? [] : [radiusCm, length - radiusCm],
  );
  return best(places, radiusCm, grounds, thirst, { hasShade: true, mustPass });
}

/** The best place of all, beside one of the beds, where a butt is out of the way. */
export function spotByBeds(radiusCm: number, grounds: Grounds, thirst: Thirst): Spot | undefined {
  const everyHalfMetre = (length: number) => {
    const n = Math.max(1, Math.round(length / 50));
    return Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * length);
  };
  const places = grounds.beds.flatMap((bed) => along(bed.shape, radiusCm, everyHalfMetre));
  return best(places, radiusCm, grounds, thirst, { hasShade: false, mustPass: false });
}

interface Side {
  from: Vec;
  /** One centimetre along it. */
  step: Vec;
  length: number;
}

function sidesOf(shape: Shape): Side[] {
  const corners = outline(shape);
  return corners.flatMap((from, i) => {
    const to = corners[(i + 1) % corners.length] as Vec;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length === 0) return [];
    return [{ from, step: { x: (to.x - from.x) / length, y: (to.y - from.y) / length }, length }];
  });
}

/** Places just outside each side of a shape, at the given distances from its corner. */
function along(shape: Shape, radiusCm: number, at: (length: number) => number[]): Place[] {
  return sidesOf(shape).flatMap(({ from, step, length }) => {
    const middle = { x: from.x + (step.x * length) / 2, y: from.y + (step.y * length) / 2 };
    const isOutside = distanceToShape(shape, { x: middle.x + step.y, y: middle.y - step.x }) > 0;
    const facing = isOutside ? { x: step.y, y: -step.x } : { x: -step.y, y: step.x };
    const out = radiusCm + GAP_CM;
    return at(length).map((cm) => ({
      at: {
        x: Math.round(from.x + step.x * cm + facing.x * out),
        y: Math.round(from.y + step.y * cm + facing.y * out),
      },
      facing,
      against: shape,
    }));
  });
}

interface Thing {
  id: string;
  shape: Shape;
}

/** Free, and with the shortest walk to the beds. One that narrows the way past counts as further. */
function best(
  places: Place[],
  radiusCm: number,
  { plot, beds, structures, areas, trees }: Grounds,
  thirst: Thirst,
  { hasShade, mustPass }: { hasShade: boolean; mustPass: boolean },
): Spot | undefined {
  const { widthCm: w, heightCm: h, boundary } = plot;
  const ground: Shape = boundary ?? { type: 'rect', x: 0, y: 0, w, h };
  const things: Thing[] = [
    ...beds,
    ...structures,
    ...areas.filter(({ kind }) => kind !== 'path' && kind !== 'grass'),
    ...trees.map(({ id, x, y }) => ({
      id,
      shape: { type: 'circle' as const, cx: x, cy: y, r: TRUNK_CM },
    })),
  ];
  const north = towards(0, plot.northBearingDeg);
  let found: { spot: Spot; score: number } | undefined;
  for (const place of places) {
    const { at, facing } = place;
    if (things.some(({ shape }) => distanceToShape(shape, at) < radiusCm)) continue;
    if (!rim(at, radiusCm).every((p) => contains(ground, p))) continue;
    const walk = walkFrom(at, thirst);
    if (!walk) continue;
    const spot: Spot = {
      at,
      radiusCm,
      ...walk,
      // Within 45 degrees of north.
      isShaded: hasShade && facing.x * north.x + facing.y * north.y > 0.7,
    };
    let score = spot.walkM - (spot.isShaded ? WORTH_M.shade : 0);
    const way = narrowed(place, radiusCm, things);
    if (way) {
      if (mustPass) continue;
      const { pastId, fromCm, toCm, lostCm } = way;
      spot.narrows = { pastId, fromCm: Math.round(fromCm), toCm: Math.round(toCm) };
      score += (WORTH_M.passage * lostCm) / PASSAGE_CM;
    }
    if (!found || score < found.score) found = { spot, score };
  }
  return found?.spot;
}

/** Points round the rim of a butt, a hair inside it, so that it may stand against the boundary. */
const rim = ({ x, y }: Vec, radiusCm: number) =>
  outline({ type: 'circle', cx: x, cy: y, r: radiusCm - 0.1 });

/**
 * The way past that a butt takes the most of, if it leaves too little. Such a way runs between what
 * the butt stands against and another thing, and is as wide as its narrowest place near the butt. A
 * bed beside the butt, or inside the roof, is no nearer to it than to the wall, so there is nothing
 * to lose.
 */
function narrowed(
  { at, against }: Place,
  radiusCm: number,
  things: Thing[],
): { pastId: string; fromCm: number; toCm: number; lostCm: number } | undefined {
  const walls = edgeNear(against, at, radiusCm + PASSAGE_CM);
  return things
    .map(({ id, shape }) => ({ id, shape, toCm: distanceToShape(shape, at) - radiusCm }))
    .filter(({ toCm }) => toCm < PASSAGE_CM)
    .map(({ id, shape, toCm }) => {
      const fromCm = Math.min(...walls.map((wall) => gapBetween(wall, shape)));
      return { pastId: id, fromCm, toCm, lostCm: Math.min(fromCm, PASSAGE_CM) - toCm };
    })
    .filter(({ fromCm, toCm }) => fromCm >= PATH_CM && fromCm - toCm > 1) // whole centimetres
    .sort((a, b) => b.lostCm - a.lostCm)[0];
}

/** The pieces of the edge of a shape that are within reach of a place. */
function edgeNear(shape: Shape, { x, y }: Vec, reachCm: number): Shape[] {
  return sidesOf(shape).flatMap(({ from, step, length }): Shape[] => {
    const ahead = (x - from.x) * step.x + (y - from.y) * step.y;
    const beside = (x - from.x) * step.y - (y - from.y) * step.x;
    const half = Math.sqrt(Math.max(0, reachCm ** 2 - beside ** 2));
    const [start, end] = [Math.max(0, ahead - half), Math.min(length, ahead + half)];
    const on = (cm: number): [number, number] => [from.x + step.x * cm, from.y + step.y * cm];
    return start < end ? [{ type: 'polygon', points: [on(start), on(end)] }] : [];
  });
}

/** From the edge of one to the edge of the other. */
export const gapBetween = (a: Shape, b: Shape): number =>
  Math.min(
    ...outline(a).map((p) => distanceToShape(b, p)),
    ...outline(b).map((p) => distanceToShape(a, p)),
  );
