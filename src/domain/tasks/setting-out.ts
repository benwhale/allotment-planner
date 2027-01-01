/** How a crop goes into the ground: how deep, where the rows go, and how far apart in the row. */
import { compassPoint, localBedShape, rotationOf, unrotatedBounds } from '../geometry';
import { small } from '../reasons';
import { firstStage, isTransplanted, methodOf } from '../schedule';
import { fitOf, standing } from '../sharing';
import type { Fit } from '../spacing';
import type { Bed, Rect, Shape, Task } from '../types';
import type { Placed } from './gather';
import { joined } from './names';

/** Places along one side of the bed, in centimetres from the side or end that is named. */
export interface Readings {
  cm: number[];
  /** 'north side', or 'west end' when it is measured along the length of the bed. */
  from: string;
}

export interface SettingOut {
  /** How deep the seed, set, clove or tuber goes. Absent when nobody knows, and for plants. */
  depthCm?: number | undefined;
  /** Absent for what does not go into its bed yet: it goes in pots, or a seedbed. */
  ground?: Ground | undefined;
}

interface Ground {
  fit: Pick<Fit, 'pattern' | 'rows' | 'inRowCm' | 'betweenRowCm' | 'rings'>;
  /** Whether there is only one place for a plant. */
  isOne: boolean;
  /** Where the rows go. Absent where the bed has no straight side to measure from. */
  rows?: Readings | undefined;
  /** Where the rows begin and end, or the place of a single plant, unless they fill the bed. */
  along?: Readings | undefined;
  /** Whether a plant or row without readings is about in the middle of the bed. */
  isMiddle: boolean;
  /** Whether the rows go from one end of the bed to the other. */
  fills?: boolean | undefined;
  /** It has only a part of the bed. */
  isPart: boolean;
  isSown: boolean;
  /** What is sown closer than it is to grow: in a thin row, or a few seeds at each place. */
  thin?: { by: 'row' | 'spot'; toCm: number } | undefined;
  /** Sown several to a pot, and planted as they are. */
  isClump: boolean;
}

/** Undefined for a job that puts nothing into soil. */
export function settingOut(
  { action, plantingId }: Pick<Task, 'action' | 'plantingId'>,
  placed: readonly Placed[],
  beds: readonly Bed[],
  northBearingDeg: number,
): SettingOut | undefined {
  const stage = action && 'stage' in action ? action.stage : undefined;
  if (stage !== 'sowIndoors' && stage !== 'sowDirect' && stage !== 'plantOut') return undefined;
  const one = placed.find(({ planting }) => planting.id === plantingId);
  if (!one) return undefined;
  const { planting, ctx } = one;
  const method = methodOf(ctx.crop, planting.methodId);
  // What was raised first goes in as deep as it stood, and the depth in the library is for its seed.
  const depthCm = stage === firstStage(method) ? method.depthCm : undefined;
  const isMovedLater =
    stage === 'sowIndoors' ||
    (stage === 'sowDirect' && (isTransplanted(method) || planting.plan.plantOut !== undefined));
  const bed = beds.find(({ id }) => id === planting.bedId);
  if (!bed || isMovedLater) return depthCm === undefined ? undefined : { depthCm };
  const mates = placed.filter((other) => other.planting.bedId === bed.id);
  const fit = fitOf(
    standing(planting, ctx),
    bed,
    mates.map((other) => standing(other.planting, other.ctx)),
  );
  return {
    depthCm,
    ground: {
      fit,
      isOne: fit.positions.length === 1,
      ...placesOf(fit, bed.shape, northBearingDeg),
      isMiddle: isMiddle(fit, bed.shape),
      isPart: planting.region !== undefined,
      isSown: stage === 'sowDirect',
      thin: stage === 'sowDirect' ? thinOf(ctx.crop, fit) : undefined,
      isClump: stage !== firstStage(method) && /\bin clumps\b/i.test(method.label),
    },
  };
}

/**
 * The jobs to thin a crop are what says that it is sown closer than it is to grow, and how far apart
 * it ends up. That goes before the space on the map where the two differ, unless the space is the
 * owner's own or the variety's.
 */
function thinOf({ care, spacing }: Placed['ctx']['crop'], fit: Fit): Ground['thin'] {
  const jobs = care.filter((c) => c.afterStage === 'sowDirect' && /^thin/i.test(c.name));
  const last = jobs.at(-1);
  if (!last) return undefined;
  const toCm = fit.inRowCm;
  if (/each spot/i.test(last.name)) return { by: 'spot', toCm };
  // Sweet peas are thinned only 'if you sowed them closer'.
  if (/^if you sowed/i.test(last.note ?? '')) return undefined;
  const [, least, most = least] = /(\d+)(?: to (\d+))? cm/.exec(`${last.name}. ${last.note}`) ?? [];
  const isUsual = fit.pattern === 'rows' && fit.inRowCm === spacing.inRowCm;
  if (!isUsual || !least) return { by: 'row', toCm };
  return { by: 'row', toCm: Math.min(Math.max(toCm, Number(least)), Number(most)) };
}

/** Further than this from the middle of a bed is not in the middle. */
const MIDDLE_CM = 10;

function isMiddle({ positions }: Fit, shape: Shape): boolean {
  const box = unrotatedBounds(localBedShape(shape));
  const mean = (axis: 'x' | 'y') =>
    positions.reduce((sum, p) => sum + p[axis], 0) / Math.max(1, positions.length);
  return Math.hypot(mean('x') - box.w / 2, mean('y') - box.h / 2) <= MIDDLE_CM;
}

/** Rows that stop this far short of where they could have begun do not fill the bed. */
const SHORT_CM = 15;
/** Two plants are in the same row when they are no further out of line than this. */
const SAME_ROW_CM = 1;

/** The rows as a tape measure has them, from the sides that are at the top and the left on the map. */
function placesOf(
  { positions, pattern, inRowCm, rowDirectionDeg }: Fit,
  shape: Shape,
  northBearingDeg: number,
): Pick<Ground, 'rows' | 'along' | 'fills'> {
  const turn = ((rowDirectionDeg % 180) + 180) % 180;
  // One plant has its place whichever way its row would run.
  const isOne = positions.length === 1;
  const isUpright = Math.abs(turn - 90) < 1;
  const isLevel = turn < 1 || turn > 179 || (isOne && !isUpright);
  if (!['rows', 'square', 'staggered', 'single'].includes(pattern) || !(isLevel || isUpright))
    return {};
  const whole = localBedShape(shape);
  const box = unrotatedBounds(whole);
  const isLong = { x: box.w > box.h, y: box.h > box.w };
  const readings = (axis: 'x' | 'y', cm: number[]): Readings | undefined => {
    if (!isStraight(whole, axis)) return undefined;
    // The way out over that side, from the top of the map on, and then from north.
    const out = rotationOf(shape) + (axis === 'x' ? 270 : 0) - northBearingDeg;
    return { cm, from: `${compassPoint(out)} ${isLong[axis] ? 'end' : 'side'}` };
  };
  const [across, along] = isLevel ? (['y', 'x'] as const) : (['x', 'y'] as const);
  const levels: number[] = [];
  for (const at of positions.map((p) => p[across]).sort((a, b) => a - b)) {
    if (at - (levels.at(-1) ?? Number.NEGATIVE_INFINITY) > SAME_ROW_CM) levels.push(at);
  }
  const spots = positions.map((p) => p[along]);
  const [first, last] = [Math.min(...spots), Math.max(...spots)];
  const length = isLevel ? box.w : box.h;
  // Half a gap at either end is what every row has, and what does not come out even.
  const fills = first <= inRowCm + SHORT_CM && length - last <= inRowCm + SHORT_CM;
  return {
    fills,
    rows: readings(across, levels),
    ...((isOne || !fills) && { along: readings(along, isOne ? [first] : [first, last]) }),
  };
}

/** Whether the left (x) or the top (y) of a bed is a straight side for at least most of its length. */
function isStraight(whole: Shape, axis: 'x' | 'y'): boolean {
  if (whole.type === 'rect') return true;
  if (whole.type === 'circle') return false;
  const other = axis === 'x' ? 'y' : 'x';
  const box: Pick<Rect, 'w' | 'h'> = unrotatedBounds(whole);
  const at = (i: number) => {
    const [x, y] = whole.points[i % whole.points.length] as [number, number];
    return { x, y };
  };
  const straight = whole.points.reduce((sum, _, i) => {
    const [a, b] = [at(i), at(i + 1)];
    const isOnSide = Math.max(a[axis], b[axis]) <= 1;
    return isOnSide ? sum + Math.abs(a[other] - b[other]) : sum;
  }, 0);
  return straight >= (axis === 'x' ? box.h : box.w) / 2;
}

// ── In words ─────────────────────────────────────────────────────────────────

/** A tape measure has one of these on it. */
export type TapeUnit = 'cm' | 'in';

const CM_PER = { cm: 1, in: 2.54 } as const;

/** To the nearest whole one, or to so many parts of one. */
const figure = (cm: number, unit: TapeUnit, parts = 1): string =>
  String(Math.round((cm / CM_PER[unit]) * parts) / parts);

/** Finer for what is small. */
const measure = (cm: number, unit: TapeUnit, parts = unit === 'cm' ? 2 : 4): string =>
  `${figure(cm, unit, cm < 10 * CM_PER[unit] ? parts : 1)} ${unit}`;

/** Seed is raked in when it goes no deeper than this. */
const RAKED_CM = 3;
/** What stands as close as this is sown in a thin line, and not seed by seed. */
const THIN_LINE_CM = 5;
const ON_MAP = 'where the map shows';

/** More rows than this are counted from the first one, if they are evenly spaced. */
const NAMED_ROWS = 6;

/** The same lines as sentences, for paper: 'Depth: 2 cm. Rows: 15 and 45 cm from the north side.' */
export const settingOutWords = (how: SettingOut, unit?: TapeUnit): string =>
  settingOutLines(how, unit)
    .map(({ about, words }) => `${about}: ${small(words)}.`)
    .join(' ');

/** Each line with what it is about: 'Rows', 'at 15, 45, 75 and 105 cm from the north side'. */
export function settingOutLines(
  { depthCm, ground }: SettingOut,
  unit: TapeUnit = 'cm',
): { about: 'Depth' | 'Rows' | 'In the row' | 'Where' | 'Apart' | 'Seeds'; words: string }[] {
  const lines: ReturnType<typeof settingOutLines> = [];
  if (depthCm) {
    const words =
      depthCm < 1 ? 'Just under the surface' : measure(depthCm, unit, unit === 'cm' ? 10 : 4);
    lines.push({ about: 'Depth', words });
  }
  if (!ground) return lines;
  const { fit, isOne, rows, along, thin, isMiddle, isPart, isSown, isClump } = ground;
  const apart = measure(thin?.toCm ?? fit.inRowCm, unit);
  const [ring] = fit.rings ?? [];
  if (fit.pattern === 'scatter') {
    lines.push({
      about: 'Where',
      words: `Scattered over the ground and ${(depthCm ?? 0) > RAKED_CM ? 'covered' : 'raked in'}`,
    });
    return lines;
  }
  if (fit.pattern === 'beside') {
    lines.push({ about: 'Where', words: 'One at the foot of each plant that they climb' });
    return lines;
  }
  if (ring) {
    const across = `${measure(ring.acrossCm, unit)} across`;
    const wigwams = fit.rows === 1 ? 'a wigwam' : `${fit.rows} wigwams`;
    lines.push({ about: 'Where', words: `Round ${wigwams}, ${across}` });
  } else if (fit.pattern === 'gaps') {
    lines.push({ about: 'Where', words: 'In the gaps between the other plants' });
  } else if (isOne) {
    const from = [rows, along].flatMap((r) => (r ? readingWords(r, unit) : []));
    lines.push({
      about: 'Where',
      words: from.join(' and ') || (isMiddle ? 'In the middle' : `One, ${ON_MAP} it`),
    });
    if (thin?.by === 'spot') {
      lines.push({ about: 'Seeds', words: '2 or 3, then keep the strongest' });
    }
    return lines;
  } else {
    const wide = `${fit.rows} rows, ${measure(fit.betweenRowCm, unit)} apart`;
    const one = isMiddle ? 'One, down the middle' : `One, ${ON_MAP} it`;
    const many = isPart && !isMiddle ? `${wide}, ${ON_MAP} them` : wide;
    const plain = fit.rows === 1 ? one : many;
    lines.push({ about: 'Rows', words: rows ? rowWords(rows, unit) : plain });
    if (along) {
      const [first = 0, last = 0] = along.cm;
      const span = `${figure(first, unit)} and ${figure(last, unit)} ${unit}`;
      lines.push({ about: 'Where', words: `Between ${span} from the ${along.from}` });
    } else if (rows && isPart && !ground.fills) {
      lines.push({ about: 'Where', words: `In part of the bed, ${ON_MAP} them` });
    }
  }
  const isInRows = !ring && fit.pattern !== 'gaps';
  const spaced = () => {
    if (isClump) return 'Plant each clump whole, without splitting it';
    if (thin?.by === 'spot') return `2 or 3 seeds every ${apart}, then keep the strongest`;
    if (thin) return `Sow thinly, then thin to one every ${apart}`;
    const isLine = isSown && fit.inRowCm <= THIN_LINE_CM;
    return isLine ? `Sow thinly, about one every ${apart}` : `One every ${apart}`;
  };
  const offset = fit.pattern === 'staggered' ? ', each row half a gap along from the last' : '';
  lines.push({
    about: isInRows ? 'In the row' : 'Apart',
    words: `${spaced()}${isClump ? '' : offset}`,
  });
  return lines;
}

/** '15, 45, 75 and 105 cm from the north side' */
const readingWords = ({ cm, from }: Readings, unit: TapeUnit): string =>
  `${joined(cm.map((at) => figure(at, unit)))} ${unit} from the ${from}`;

function rowWords(rows: Readings, unit: TapeUnit): string {
  const { cm, from } = rows;
  const [first = 0, second = 0] = cm;
  const gap = second - first;
  const isEven = cm.every((at, i) => Math.abs(at - first - i * gap) < 1);
  if (cm.length <= NAMED_ROWS || !isEven) return readingWords(rows, unit);
  const last = cm.at(-1) ?? 0;
  // With the last one named, what the gap is rounded by does not add up on the way there.
  return `${cm.length} rows, about ${measure(gap, unit)} apart, from ${figure(first, unit)} to ${figure(last, unit)} ${unit} from the ${from}`;
}
