/** Where on the plot a water butt should stand: near the beds that need the most water. */
import { areaM2, distanceToShape, outline, type Vec } from '../geometry';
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
}

export interface Grounds {
  plot: Pick<Plot, 'widthCm' | 'heightCm' | 'northBearingDeg'>;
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
/** For a person with a can or a barrow to get past. */
const PASSAGE_CM = 45;
/** What counts besides the walk, in metres of it. */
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

/** A place against a wall, and which way that wall faces. */
interface Place {
  at: Vec;
  facing: Vec;
}

/** The best place at the foot of a downpipe, which is at one end or the other of a wall. */
export function spotByRoof(
  roof: Structure,
  radiusCm: number,
  grounds: Grounds,
  thirst: Thirst,
): Spot | undefined {
  const places = along(roof.shape, radiusCm, (length) =>
    length < radiusCm * 2 ? [] : [radiusCm, length - radiusCm],
  );
  return best(places, radiusCm, grounds, thirst, true);
}

/** The best place of all, beside one of the beds, where a butt is out of the way. */
export function spotByBeds(radiusCm: number, grounds: Grounds, thirst: Thirst): Spot | undefined {
  const everyHalfMetre = (length: number) => {
    const n = Math.max(1, Math.round(length / 50));
    return Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * length);
  };
  const places = grounds.beds.flatMap((bed) => along(bed.shape, radiusCm, everyHalfMetre));
  return best(places, radiusCm, grounds, thirst, false);
}

/** Places just outside each side of a shape, at the given distances from its corner. */
function along(shape: Shape, radiusCm: number, at: (length: number) => number[]): Place[] {
  const corners = outline(shape);
  return corners.flatMap((from, i) => {
    const to = corners[(i + 1) % corners.length] as Vec;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length === 0) return [];
    const step = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
    const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const isOutside = distanceToShape(shape, { x: middle.x + step.y, y: middle.y - step.x }) > 0;
    const facing = isOutside ? { x: step.y, y: -step.x } : { x: -step.y, y: step.x };
    const out = radiusCm + GAP_CM;
    return at(length).map((cm) => ({
      at: {
        x: Math.round(from.x + step.x * cm + facing.x * out),
        y: Math.round(from.y + step.y * cm + facing.y * out),
      },
      facing,
    }));
  });
}

/** Free, and with the shortest walk to the beds. A place that leaves room to get past goes first. */
function best(
  places: Place[],
  radiusCm: number,
  { plot, beds, structures, areas, trees }: Grounds,
  thirst: Thirst,
  hasShade: boolean,
): Spot | undefined {
  const inTheWay: Shape[] = [
    ...beds.map((b) => b.shape),
    ...structures.map((s) => s.shape),
    ...areas.filter((a) => a.kind !== 'path' && a.kind !== 'grass').map((a) => a.shape),
    ...trees.map((t): Shape => ({ type: 'circle', cx: t.x, cy: t.y, r: TRUNK_CM })),
  ];
  const north = towards(0, plot.northBearingDeg);
  let found: { spot: Spot; score: number } | undefined;
  for (const { at, facing } of places) {
    const edge = Math.min(at.x, at.y, plot.widthCm - at.x, plot.heightCm - at.y);
    if (edge < radiusCm) continue;
    const gaps = inTheWay.map((shape) => distanceToShape(shape, at)).sort((a, b) => a - b);
    const [beside = Infinity, across = Infinity] = gaps;
    if (beside < radiusCm) continue;
    const walk = walkFrom(at, thirst);
    if (!walk) continue;
    // Within 45 degrees of north.
    const isShaded = hasShade && facing.x * north.x + facing.y * north.y > 0.7;
    const isInTheWay = across < radiusCm + PASSAGE_CM;
    const score = walk.walkM - (isShaded ? WORTH_M.shade : 0) + (isInTheWay ? WORTH_M.passage : 0);
    if (!found || score < found.score) found = { spot: { at, radiusCm, ...walk, isShaded }, score };
  }
  return found?.spot;
}
