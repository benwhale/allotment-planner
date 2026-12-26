/**
 * One column of soil and what a day does to it (research 03 §2.2).
 *
 * Roots draw freely on the first part of the water within reach (FAO-56's readily available water)
 * and with growing difficulty on the rest. Drying out, a column loses the easy part and then the
 * rest, exactly as in FAO-56. Rain and watering come in from the top, where most roots are, so they
 * fill the easy part first: a good soak on parched ground is a drink at once, though the subsoil
 * below is still dry. A sprinkle is not: until the easy part holds a day's drink, `dryness` still
 * shows how dry the rest is. FAO's later model, AquaCrop, makes a like allowance (reference manual
 * 7.3, section 3.2.2): stress eases once the topsoil has filled up, though the subsoil has not.
 *
 * Both parts are kept as shares gone, so they carry over when roots deepen or crops change. The line
 * between them moves with the weather (FAO-56: stress starts sooner when a crop is drinking fast),
 * but the water stays where it is.
 */
import { rootsAbove } from '../influences';
import type { Bed, Cover, SoilCheck, WateringMethod } from '../types';
import type { Demand } from './crop-demand';
import type { Patch } from './patches';
import { TURNS, turnOf } from './priority';
import { type BedSurface, blocksRain } from './surface';
import type { DayWeather } from './timeline';

/** The most to ask for in one go. More is a chore and starts to run straight through. */
export const MAX_SOAK_MM = 25;

/** Share of poured water that reaches the roots. */
export const EFFICIENCY: Record<WateringMethod, number> = { can: 0.9, hose: 0.8, drip: 0.95 };

/** Drying under each cover, against the open. */
export const COVER_DRYING: Record<Cover, number> = {
  open: 1,
  fleece: 0.85,
  mesh: 0.85,
  cloche: 0.85,
  coldframe: 0.85,
  polytunnel: 0.7,
  greenhouse: 0.7,
};
/** Share of rain that gets through fleece and mesh. */
const POROUS_COVER_RAIN = 0.8;
const EXPOSURE_DRYING: Record<Bed['exposure'], number> = {
  sheltered: 0.95, // estimate: the research only gives a figure for exposed beds
  normal: 1,
  exposed: 1.1,
};
/** Drying saved by full shade. */
const SHADE_SAVING = 0.4;
/** Drying saved by mulch on ground with no leaves over it. */
const MULCH_SAVING = 0.25;

/** Showers below this wet the leaves and the crust, not the roots. */
export const LIGHT_RAIN_MM = 2;
/** On clay and slopes, half of the rain above this runs off. */
const HEAVY_RAIN_MM = 25;

/** Seeds and small plants live in the top few centimetres, which can dry past wilting point. */
const TOP_LAYER = { sownCm: 5, plantedCm: 10, extraWater: 1.3, comfortableShare: 0.4 };

/** Soil that feels dry is past the point of needing water, by at least this share of the rest. */
const FELT_DRY = 0.05;

/** Plants this far along the scale of `dryness` get a drink when the can comes round. */
const WORTH_WATERING = 0.5;
/**
 * How much of the rest can go, after the easy water, before a crop that can do without is given any.
 * By then it gets about a third of what it would drink. The RHS has such crops watered "in very dry
 * spells" and gives no figure. With this one, onions and leeks go two weeks without rain in an
 * ordinary July, and rhubarb a month.
 */
export const HARDY_SPARE = 0.7;
/** This much of a soak will do: nobody goes back to a bed for the rest of it. */
const NEARLY_ALL = 0.75;

/** Whether it is only to be watered in its own time, and not along with the others. */
export const isPatient = ({ priority }: Demand): boolean => priority.rank === 'last';

/** Water coming in from above, in millimetres. */
export interface Arriving {
  /** What lands on the soil. */
  soilMm: number;
  /** The part of it that sinks to the roots. */
  rootsMm: number;
}

/** The weather as it reaches one bed on one day. */
export interface Conditions {
  weather: DayWeather;
  surface: BedSurface;
  /** Multiplier on evapotranspiration from cover, roof, wind and shade. */
  drying: number;
  /** What a day with this much rain brings to the bed. */
  reaching: (rainMm: number) => Arriving;
  /** What keeps the rain off altogether, if anything does. */
  shelter: Cover | null;
  /** What tree and hedge roots want, mm a day from every depth. */
  treeMm: number;
  trees: { kind: 'tree' | 'hedge'; id: string; mm: number }[];
}

export function conditionsFor(input: {
  weather: DayWeather;
  bed: Pick<Bed, 'soil' | 'slope' | 'exposure'>;
  surface: BedSurface;
  around: {
    uptakePerEt0: number;
    rainLostFrac: number;
    shadeFrac: number;
    bySource: { kind: 'tree' | 'hedge'; id: string; uptakePerEt0: number }[];
  };
  roof: { cover: Cover; frac: number } | null;
}): Conditions {
  const { weather, bed, surface, around } = input;
  const covered = blocksRain(surface.cover);
  // A cover put on by hand inside a tunnel does not dry the bed twice.
  const roof = covered ? null : input.roof;
  const roofDrying = roof ? 1 - roof.frac * (1 - COVER_DRYING[roof.cover]) : 1;

  let openTo = covered ? 0 : (1 - around.rainLostFrac) * (1 - (roof?.frac ?? 0));
  if (surface.cover === 'fleece' || surface.cover === 'mesh') openTo *= POROUS_COVER_RAIN;
  const shedsWater = bed.soil === 'clay' || bed.slope;
  return {
    weather,
    surface,
    reaching: (rainMm) => {
      const soilMm = rainMm * openTo;
      let rootsMm = soilMm < LIGHT_RAIN_MM ? 0 : soilMm;
      if (rootsMm > HEAVY_RAIN_MM && shedsWater) {
        rootsMm = HEAVY_RAIN_MM + (rootsMm - HEAVY_RAIN_MM) / 2;
      }
      return { soilMm, rootsMm };
    },
    drying:
      COVER_DRYING[surface.cover] *
      roofDrying *
      EXPOSURE_DRYING[bed.exposure] *
      (1 - SHADE_SAVING * around.shadeFrac),
    shelter: covered ? surface.cover : roof && roof.frac > 0.5 ? roof.cover : null,
    treeMm: around.uptakePerEt0 * weather.et0Mm,
    trees: around.bySource.map((s) => ({
      kind: s.kind,
      id: s.id,
      mm: s.uptakePerEt0 * weather.et0Mm,
    })),
  };
}

/** Shares gone, 0 to 1: of the easy water, of the rest, and from the top layer. */
interface Gone {
  easy: number;
  rest: number;
  top: number;
}

/** One day of a column. What is gone is as it stood at the end of the day. */
export interface ColumnDay extends Gone {
  index: number;
  demand: Demand;
  /** Water the soil can hold in reach of the roots, and the easy part of it. */
  tawMm: number;
  rawMm: number;
  /** Water the top layer can hold. */
  topMm: number;
  /** What crop and trees drink on a usual day at the moment. */
  drinkMm: number;
  /** What each of them got that day, from within reach of the crop's roots. */
  cropMm: number;
  treeMm: number;
  /** The ground to pour on. Changes when plants grow, and when others come and go. */
  areaM2: number;
  /** What the sun took from the top layer that day. */
  topUseMm: number;
  /** The share of the rest that can go before it is time to water. 0 for most crops. */
  spare: number;
  /** The day's watering, which the next can goes on with. Null until there is one. */
  soak: {
    /** Its turn, if it was worth watering just before the first can. */
    turn: number | null;
    mm: number;
  } | null;
  /** Whole days that it would have lasted without the first can of the day, if there was one. */
  lastedWithout: number | null;
  /** Millimetres gone from within reach of the roots. */
  depletionMm: number;
  /** 0 = plenty, 1 = it is time to water, 2 = nothing left. */
  dryness: number;
  /** The same once rain that is likely later that day has fallen. Only for today. */
  drynessIfRain?: number;
  /** Whole days from this one until it needs water. Null when it does not as far as is known. */
  daysUntilWater: number | null;
}

export interface Column extends Gone {
  /** Null for the bed as a whole. */
  patch: Patch | null;
  /** Average daily use over about a week. Fast use brings stress on sooner. */
  recentUseMm: number | null;
  /** See `ColumnDay`. */
  spare: number;
  days: ColumnDay[];
}

export function newColumn(patch: Patch | null, from?: Column): Column {
  const { easy = 0, rest = 0, top = 0 } = from ?? {};
  return { patch, easy, rest, top, recentUseMm: null, spare: 0, days: [] };
}

/**
 * What a crop can spare grows with its patience, but not while it is waiting for water. Otherwise a
 * thirsty bed would turn Fine without a drop.
 */
function spareOn({ spare, days }: Column, { patience }: Demand): number {
  const isWaiting = (days.at(-1)?.dryness ?? 0) >= 1;
  return Math.min(HARDY_SPARE * patience, isWaiting ? spare : HARDY_SPARE);
}

/** Moves the line between the easy water and the rest, to a share of all the water in reach. */
function moveLine(column: Column, easyShare: number): void {
  const before = column.days.at(-1);
  if (!before) return;
  const was = before.rawMm / before.tawMm;
  const goneEasy = column.easy * was;
  const goneRest = column.rest * (1 - was);
  // A slice of the rest that becomes easy brings along what is gone from it, and the other way round.
  const moved =
    easyShare > was ? Math.min(easyShare - was, goneRest) : Math.min(0, easyShare - goneEasy);
  column.easy = clamp((goneEasy + moved) / easyShare, 0, 1);
  column.rest = clamp((goneRest - moved) / (1 - easyShare), 0, 1);
}

/** Starts a day: what crop, trees and sun take out. Rain, watering and checks come after. */
export function startDay(
  column: Column,
  index: number,
  demand: Demand,
  soil: { awcMmPerCm: number; depthCm: number },
  areaM2: number,
  day: Conditions,
): void {
  column.spare = spareOn(column, demand);
  const rootedCm = Math.min(demand.rootCm, soil.depthCm);
  const tawMm = soil.awcMmPerCm * rootedCm;
  const topCm = demand.young === 'planted' ? TOP_LAYER.plantedCm : TOP_LAYER.sownCm;
  const topMm = soil.awcMmPerCm * Math.min(topCm, soil.depthCm) * TOP_LAYER.extraWater;

  const mulch = day.surface.mulch === 'none' ? 1 : 1 - MULCH_SAVING * (1 - demand.canopy);
  const open = day.weather.et0Mm * day.drying * mulch;
  const cropMm = open * demand.kc;
  const recentUseMm = column.recentUseMm ?? cropMm;
  column.recentUseMm = recentUseMm + (cropMm - recentUseMm) / 7;
  const easyShare = clamp(demand.depletionP + 0.04 * (5 - column.recentUseMm), 0.1, 0.8);
  moveLine(column, easyShare);
  const rawMm = easyShare * tawMm;

  // The easy water first. What is still wanted after that comes ever more slowly (FAO-56 eq. 84).
  const treeMm = day.treeMm * rootsAbove(rootedCm);
  const wanted = cropMm + treeMm;
  const fromEasy = Math.min(wanted, (1 - column.easy) * rawMm);
  const fromRest = (wanted - fromEasy) * (1 - column.rest);
  column.easy = fromEasy < wanted ? 1 : clamp(column.easy + fromEasy / rawMm, 0, 1);
  column.rest = clamp(column.rest + fromRest / (tawMm - rawMm), 0, 1);
  const supply = wanted > 0 ? (fromEasy + fromRest) / wanted : 1;

  const dampness = Math.min(1, (1 - column.top) / (1 - TOP_LAYER.comfortableShare));
  const evaporated = open * (1 - demand.canopy) * dampness;
  column.top = clamp(column.top + evaporated / topMm, 0, 1);

  column.days.push({
    index,
    demand,
    tawMm,
    rawMm,
    topMm,
    drinkMm: column.recentUseMm + treeMm,
    cropMm: cropMm * supply,
    treeMm: treeMm * supply,
    areaM2,
    topUseMm: evaporated,
    spare: column.spare,
    soak: null,
    lastedWithout: null,
    // Filled in by `endDay` and `countDown`.
    ...{ easy: 0, rest: 0, top: 0, depletionMm: 0, dryness: 0, daysUntilWater: null },
  });
}

/** Water from above: the easy part fills first, then the rest, and the surplus drains away. */
export function soakIn(column: Column, { soilMm, rootsMm }: Arriving): void {
  const { rawMm, tawMm, topMm } = latest(column);
  const toEasy = Math.min(rootsMm, column.easy * rawMm);
  column.easy = clamp(column.easy - toEasy / rawMm, 0, 1);
  column.rest = clamp(column.rest - (rootsMm - toEasy) / (tawMm - rawMm), 0, 1);
  column.top = clamp(column.top - soilMm / topMm, 0, 1);
}

/** Millimetres that would fill the soil again, and the part of that which plants are waiting for. */
function gaps(gone: Gone, day: ColumnDay): { all: number; urgent: number } {
  const easy = gone.easy * day.rawMm;
  const rest = gone.rest * (day.tawMm - day.rawMm);
  // Seedlings live in the top layer, and an empty bed is watered to get it ready for them.
  const isTopWanted = day.demand.young !== null || day.demand.canopy === 0;
  const top = isTopWanted ? gone.top * day.topMm : 0;
  return { all: Math.max(easy + rest, top), urgent: Math.max(easy, top) };
}

/** Millimetres of a good soak at the end of a day: enough to fill the soil, up to one session's. */
export function soakMm(day: ColumnDay): number {
  return Math.min(MAX_SOAK_MM, gaps(day, day).all);
}

/** What is lacking of one session's worth, on top of what it had earlier in the day. */
const restOf = ({ soak }: ColumnDay, gapMm: number): number =>
  Math.max(0, Math.min(MAX_SOAK_MM - (soak?.mm ?? 0), gapMm));

/** The soak that was begun that day: what it still lacks, and whether it was nearly all of one. */
export function soakLeft(day: ColumnDay): { mm: number; isNearlyDone: boolean } {
  const mm = restOf(day, soakMm(day));
  const had = day.soak?.mm ?? 0;
  return { mm, isNearlyDone: had > 0 && had >= NEARLY_ALL * (had + mm) };
}

/**
 * Whether plants are dry enough to water along with the neediest: half-way there, or with less than
 * a day's drink left. Young ones always are, and those that can do without only in their own time.
 */
export function isThirsty(gone: Gone, day: ColumnDay): boolean {
  const { demand, drinkMm, rawMm } = day;
  if (demand.leaveDry) return false;
  if (isPatient(demand)) return drynessOf(gone, day) >= 1;
  const isShort = (1 - gone.easy) * rawMm <= drinkMm;
  return demand.young !== null || isShort || drynessOf(gone, day) >= WORTH_WATERING;
}

/**
 * Its turn at the can, when there is not enough water for all. It keeps that for the day once the
 * watering has begun, because the next can goes on where the last one stopped.
 */
export const turnAt = (gone: Gone, day: ColumnDay): number =>
  day.soak?.turn ?? turnOf(day.demand.priority, lastsFor(gone, day));

/** Whole days until it is time to water, at the rate of the past week. 0 when it is already. */
export function lastsFor(gone: Gone, day: ColumnDay): number {
  if (drynessOf(gone, day) >= 1) return 0;
  const { rawMm, tawMm, drinkMm } = day;
  // What it takes from the rest comes ever more slowly.
  const share = (1 - gone.rest) / (1 - day.spare);
  const onTheRest = (Math.log(Math.max(1, share)) * (tawMm - rawMm)) / drinkMm;
  const roots = ((1 - gone.easy) * rawMm) / drinkMm + onTheRest;
  const surface = ((TOP_LAYER.comfortableShare - gone.top) * day.topMm) / day.topUseMm;
  return Math.max(1, Math.ceil(day.demand.young ? Math.min(roots, surface) : roots));
}

/**
 * Shares poured water out over columns, as someone watering plants does. The thirsty ones get a
 * good soak first, each in its turn, starting with what they are waiting for. Then come the others.
 * What is left goes to the subsoil, and to plants best left dry, and then runs through, wetting the
 * top on its way. Ten cans logged one by one come to the same as ten logged together.
 */
export function pour(columns: Column[], usefulLitres: number): void {
  const spots = columns.map((column) => ({ column, day: latest(column), mm: 0 }));
  const areaM2 = spots.reduce((sum, { day }) => sum + day.areaM2, 0);
  if (areaM2 === 0) return;
  for (const { column, day } of spots) {
    day.lastedWithout ??= lastsFor(column, day);
    day.soak ??= { turn: isThirsty(column, day) ? turnAt(column, day) : null, mm: 0 };
  }

  type Spot = (typeof spots)[number];
  /** Two rounds for some of them: what they are waiting for, and then the rest of a soak. */
  const soaking = (isOne: (day: ColumnDay) => boolean) =>
    (['urgent', 'all'] as const).map(
      (gap) => (s: Spot) => (isOne(s.day) ? restOf(s.day, gaps(s.column, s.day)[gap]) : 0),
    );
  const rounds: ((spot: Spot) => number)[] = [
    ...TURNS.flatMap((turn) => soaking((day) => day.soak?.turn === turn)),
    ...soaking((day) => !day.demand.leaveDry),
    (s) => gaps(s.column, s.day).all,
  ];
  let left = usefulLitres;
  for (const lacks of rounds) {
    const asked = spots.map((spot) => Math.max(0, lacks(spot) - spot.mm));
    const litres = spots.reduce((sum, { day }, i) => sum + (asked[i] ?? 0) * day.areaM2, 0);
    if (litres <= 0) continue;
    const share = Math.min(1, left / litres);
    for (const [i, spot] of spots.entries()) spot.mm += (asked[i] ?? 0) * share;
    left = Math.max(0, left - litres * share);
  }
  for (const { column, day, mm } of spots) {
    const all = mm + left / areaM2;
    soakIn(column, { soilMm: all, rootsMm: all });
    if (day.soak) day.soak.mm += all;
  }
}

/**
 * The user felt the soil, which beats whatever was worked out. A finger does not reach the subsoil,
 * so "moist" and "dry" leave that as it was, and "dry" never makes a parched bed wetter. The next
 * can begins a new soak.
 */
export function applyCheck(column: Column, state: SoilCheck['state']): void {
  latest(column).soak = null;
  if (state === 'dry') {
    column.easy = 1;
    column.rest = Math.max(column.rest, FELT_DRY);
    column.top = Math.max(column.top, (1 + FELT_DRY) * TOP_LAYER.comfortableShare);
    return;
  }
  column.easy = state === 'wet' ? 0 : 0.5;
  column.top = column.easy * TOP_LAYER.comfortableShare;
  if (state === 'wet') column.rest = 0;
}

/** Writes the state of the column down as the day's result. */
export function endDay(column: Column): void {
  const day = latest(column);
  const { easy, rest, top } = column;
  Object.assign(day, {
    easy,
    rest,
    top,
    depletionMm: easy * day.rawMm + rest * (day.tawMm - day.rawMm),
    dryness: drynessOf(column, day),
  });
}

/** Writes down how it will be once the rain that is still likely today, just let in, has fallen. */
export function noteForecast(column: Column): void {
  const day = latest(column);
  day.drynessIfRain = drynessOf(column, day);
}

/** Once every day is known, looks back from the last to tell how long each had to go. */
export function countDown(column: Column): void {
  let due: number | null = null;
  for (const day of column.days.toReversed()) {
    if (day.dryness >= 1 && !day.demand.leaveDry) due = day.index;
    day.daysUntilWater = due === null ? null : due - day.index;
    // On the days before it was watered, nobody knew that it would be.
    if (day.lastedWithout !== null && !day.demand.leaveDry) due = day.index + day.lastedWithout;
  }
}

function drynessOf(
  { easy, rest, top }: Gone,
  { rawMm, drinkMm, spare, demand }: ColumnDay,
): number {
  // With less than a day's drink in the easy part, plants feel how dry the rest is.
  const daysLeft = easy < 1 ? ((1 - easy) * rawMm) / drinkMm : 0;
  const felt = easy + rest * (1 - Math.min(1, daysLeft));
  const asksAt = 1 + spare;
  const roots = felt <= asksAt ? felt / asksAt : 1 + (felt - asksAt) / (2 - asksAt);
  const crust = TOP_LAYER.comfortableShare;
  const surface = top <= crust ? top / crust : 1 + (top - crust) / (1 - crust);
  return demand.young ? Math.max(roots, surface) : roots;
}

function latest(column: Column): ColumnDay {
  const day = column.days.at(-1);
  if (!day) throw new Error('This column of soil has no days yet');
  return day;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
