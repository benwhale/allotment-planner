/**
 * The daily soil-water balance of a bed (docs/03-architecture.md §5.3, research 03 §2.2).
 *
 * A bed is worked out as columns of soil: one for the bed as a whole and one for each planting in
 * it, because lettuces beside parsnips run dry long before the parsnips do. Every column loses
 * water to its crop and to nearby tree roots, and gains it from rain and watering. The bed's
 * headline is that of its neediest planting. "Now" means the end of today if no more rain falls, so
 * a bed that will run short this afternoon already says so in the morning. Rain still to come today
 * counts from tomorrow on, and is what `wateringAdvice` is for.
 */
import { soils } from '../../data/tables/soil';
import { hourOn } from '../clock';
import { monthOf } from '../dates';
import { areaM2 } from '../geometry';
import { type BedInfluences, influenceOn, NO_INFLUENCES } from '../influences';
import type {
  Amendment,
  Bed,
  Harvest,
  ISODate,
  Observation,
  Planting,
  RainReading,
  Reason,
  SoilCheck,
  WateringEvent,
  WateringMethod,
  WeatherDay,
} from '../types';
import {
  applyCheck,
  type Column,
  type ColumnDay,
  type Conditions,
  conditionsFor,
  countDown,
  EFFICIENCY,
  endDay,
  isPatient,
  isThirsty,
  LIGHT_RAIN_MM,
  lastsFor,
  newColumn,
  noteForecast,
  pour,
  soakIn,
  soakLeft,
  soakMm,
  startDay,
  turnAt,
} from './column';
import { type CropLookup, cropDemand, type LeaveDry } from './crop-demand';
import { ownShares, type Patch, patchesOf, presentOn, wholeBedDemand } from './patches';
import { turnOf, type WaterPriority } from './priority';
import { waterReasons } from './reasons';
import { surfaceHistory } from './surface';
import { buildTimeline, type DayWeather, type Timeline } from './timeline';

/** What the user sees: Wet, Fine, Water soon, Water today. */
export type WaterState = 'wet' | 'fine' | 'soon' | 'today';

export interface PlantingWater {
  plantingId: string;
  cropId: string;
  state: WaterState;
  /** On the same scale as the bed's. */
  dryness: number;
  daysUntilWater: number | null;
  /** In its first fortnight, when the top few centimetres matter most. */
  young: 'sown' | 'planted' | null;
  /**
   * Why it is best left dry for now, if it is: seed potatoes before their shoots are up, and bulbs
   * that are ripening. It is then only ever Wet or Fine.
   */
  leaveDry: LeaveDry | null;
  /** How badly it needs what it asks for, and why. */
  priority: WaterPriority;
  /** Its turn when there is not enough water for everything. 0 = first. */
  turn: number;
  /** How much of a soak it has had today, if it could not wait for one: all, or near enough, or part. */
  served: 'all' | 'part' | null;
  /** The ground to pour on, in square metres. */
  areaM2: number;
  /** That as a share of the ground that it has to itself: less than all while the plants are small. */
  wetted: number;
  /**
   * Its part of the bed's `needLitres`. 0 = it can wait, whatever its neighbours want. The last drops
   * of a soak that a neighbour had earlier today are on the bill of whoever comes after it.
   */
  needLitres: number;
}

export interface WaterDay {
  date: ISODate;
  when: 'past' | 'today' | 'forecast';
  /**
   * The bed's on that day, from whatever grew there then. For days to come: if nobody waters. "Water
   * soon" fades out over the last five days, because what comes after them is not known.
   */
  state: WaterState;
  /**
   * Rain counted, before trees took their share: for today, what has fallen so far. None for a bed
   * that was under cover.
   */
  rainMm: number;
  rainSource: DayWeather['source'];
  /** Set on days when a cover or a roof kept the rain off. There is then no `forecast` either. */
  isCovered?: true;
  /** Rain still to come that day. Unless it is likely, `rainMm` and `dryness` leave it out. */
  forecast?: { rainMm: number; probPct: number };
  wateredMm: number;
  wateredLitres: number;
  /** Used by the crop, bare soil and tree roots together. */
  usedMm: number;
  /** At the end of the day, for the planting that is neediest now. The same scale as the bed's. */
  dryness: number;
  /** For today, when more rain is likely: how much, on top of `rainMm`… */
  rainLaterMm?: number;
  /** …and how dry it will be after that. */
  drynessIfRain?: number;
  /** Set on days when the user felt the soil. */
  soilCheck?: SoilCheck['state'];
}

export interface BedWater {
  bedId: string;
  date: ISODate;
  state: WaterState;
  /**
   * False when nothing here wants water: the bed is empty, or everything in it is best left dry for
   * now. It then asks for none.
   */
  planted: boolean;
  /**
   * 0 = plenty, 1 = it is time to water, 2 = nothing left. For most crops it is time once the easy
   * water has gone, and past 1 it is the share of its daily drink that a crop goes without: at 1.3,
   * about a third. A crop that can do without is left until it gets no more than about a third. For
   * soil tone and charts.
   */
  dryness: number;
  /** Millimetres missing within reach of the roots, subsoil included. */
  depletionMm: number;
  /** Millimetres the soil holds in reach of the roots, and the part they draw on freely. */
  tawMm: number;
  rawMm: number;
  /**
   * Whole days until something needs water: 0 = today, null = not within `horizonDays`. It counts
   * what is left dry until then, such as seed potatoes that will be up by next week.
   */
  daysUntilWater: number | null;
  horizonDays: number;
  /**
   * Litres to pour when the bed is due a watering, otherwise 0. A good soak for the plants that are
   * due and for others that are thirsty: at least half-way there, down to their last day's drink, or
   * new. See `plantings[].needLitres`.
   */
  needLitres: number;
  /**
   * Litres for a good soak of everything here, due or not: enough to fill the soil, up to one
   * session's worth (25 mm).
   */
  soakLitres: number;
  /**
   * The ground to pour on, for the plants that `needLitres` is for. When it is 0, for all that grow
   * here, or all of an empty bed.
   */
  wateredAreaM2: number;
  /** Everything in the ground, neediest first and what is left dry last. */
  plantings: PlantingWater[];
  /** Every computed day, then the forecast. */
  series: WaterDay[];
  /** Why, most telling first. The UI turns them into a sentence. */
  reasons: Reason[];
  /** Rises after a soil check or a drenching, then fades. */
  confidence: 'high' | 'medium' | 'low';
  /** Days in the last fortnight with no weather data. */
  missingDays: number;
}

/** The records about beds. Rows for other beds are ignored. */
export interface BedRecords {
  plantings: Planting[];
  /** They tell that a crop past its season is still there. */
  harvests?: Harvest[];
  /** What was seen of a crop tells better how far along it is than the usual dates do. */
  observations?: Observation[];
  waterings?: WateringEvent[];
  soilChecks?: SoilCheck[];
  amendments?: Amendment[];
}

export interface BedWaterInput extends BedRecords {
  bed: Bed;
  cropOf: CropLookup;
  weather: WeatherDay[];
  rainReadings?: RainReading[];
  influences?: BedInfluences;
  /** How water gets there, for turning millimetres into litres. A can unless told otherwise. */
  method?: WateringMethod;
  today: ISODate;
  /** The hour at the plot, 0 to 23, to tell rain that has fallen today from rain to come. */
  hour?: number;
  /** The plot's, for telling what time of day things were logged. */
  timeZone?: string;
  horizonDays?: number;
}

/** Null when there is no recent weather to work from. */
export function computeBedWater(input: BedWaterInput): BedWater | null {
  const timeline = buildTimeline(input);
  return timeline && bedWaterOver(timeline, input);
}

const WET_BELOW = 0.25;
const SOON_FROM = 0.7;
/** With a slow forecast, a bed that is part-way there can wait to be mentioned. */
const SOON_WITHIN_DAYS = 5;
const URGENCY: Record<WaterState, number> = { wet: 0, fine: 1, soon: 2, today: 3 };
const isDue = (state: WaterState) => state === 'soon' || state === 'today';

/** As `computeBedWater`, for a timeline that several beds share. */
export function bedWaterOver(
  timeline: Timeline,
  input: Omit<BedWaterInput, keyof Parameters<typeof buildTimeline>[0]>,
): BedWater {
  const { bed, influences = NO_INFLUENCES, method = 'can' } = input;
  const { days, today, todayIndex } = timeline;
  const run = simulate(timeline, input, influences);

  const growing = run.patches
    .flatMap((column) => {
      const day = dayAt(column, todayIndex);
      return day ? [{ column, day, water: plantingWater(column, day) }] : [];
    })
    .sort(
      ({ water: a }, { water: b }) =>
        Number(a.leaveDry !== null) - Number(b.leaveDry !== null) ||
        URGENCY[b.state] - URGENCY[a.state] ||
        b.dryness - a.dryness,
    );
  const wants = growing.filter((g) => !g.water.leaveDry);
  const neediest = wants[0];
  const lead = neediest?.column ?? run.whole;
  const now = dayAt(lead, todayIndex) as ColumnDay;
  const state = stateAt(run, todayIndex);

  const litresOf = (mm: number, day: ColumnDay) => (mm * day.areaM2) / EFFICIENCY[method];
  if (isDue(state)) askFor(wants, litresOf);
  const all = neediest ? wants.map((w) => w.day) : [now];
  const asking = wants.filter((w) => w.water.needLitres > 0).map((w) => w.day);
  const waits = growing.flatMap((g) => g.water.daysUntilWater ?? []);

  const series = days.map((weather, index): WaterDay => {
    // Before the neediest planting went in, the bed as a whole tells the story.
    const day = dayAt(lead, index) ?? (dayAt(run.whole, index) as ColumnDay);
    const soilCheck = run.checks.get(weather.date);
    const isCovered = Boolean(run.conditions[index]?.shelter);
    const laterMm = index === todayIndex && !isCovered ? weather.rainMm - weather.fallenMm : 0;
    return {
      date: weather.date,
      when: index < todayIndex ? 'past' : index === todayIndex ? 'today' : 'forecast',
      state: stateAt(run, index),
      rainMm: isCovered ? 0 : index <= todayIndex ? weather.fallenMm : weather.rainMm,
      rainSource: weather.source,
      ...(isCovered ? { isCovered } : weather.forecast ? { forecast: weather.forecast } : {}),
      wateredMm: run.watered[index]?.mm ?? 0,
      wateredLitres: run.watered[index]?.litres ?? 0,
      usedMm: day.cropMm + day.treeMm,
      dryness: day.dryness,
      ...(laterMm > 0
        ? { rainLaterMm: laterMm, drynessIfRain: day.drynessIfRain ?? day.dryness }
        : {}),
      ...(soilCheck ? { soilCheck } : {}),
    };
  });

  const missingDays = days
    .slice(Math.max(0, todayIndex - 13), todayIndex + 1)
    .filter((d) => d.source === 'filled').length;

  return {
    bedId: bed.id,
    date: today,
    state,
    planted: neediest !== undefined,
    dryness: now.dryness,
    depletionMm: now.depletionMm,
    tawMm: now.tawMm,
    rawMm: now.rawMm,
    daysUntilWater: waits.length > 0 ? Math.min(...waits) : null,
    horizonDays: days.length - 1 - todayIndex,
    needLitres: wants.reduce((sum, w) => sum + w.water.needLitres, 0),
    soakLitres: all.reduce((sum, day) => sum + litresOf(soakMm(day), day), 0),
    wateredAreaM2: (asking.length > 0 ? asking : all).reduce((sum, day) => sum + day.areaM2, 0),
    plantings: growing.map((g) => g.water),
    series,
    reasons: waterReasons({
      timeline,
      dayAt: (index) => dayAt(lead, index) ?? (dayAt(run.whole, index) as ColumnDay),
      cropId: lead.patch?.planting.cropId,
      isAsking: isDue(state),
      conditions: run.conditions,
      watered: run.watered,
      checks: run.checks,
      isGuess: run.lastSure === null && (timeline.afterGap || todayIndex < 21),
    }),
    confidence: confidence(run.lastSure === null ? null : todayIndex - run.lastSure, missingDays),
    missingDays,
  };
}

/** This much of a soak will do: nobody goes back to a bed for the rest of it alone. */
const ENOUGH = 0.75;
/** When this much is done, the last drops go without a word to whoever comes next in the bed. */
const ALL_BUT_DROPS = 0.9;

function servedOf(day: ColumnDay): PlantingWater['served'] {
  const { done } = soakLeft(day);
  if (day.soak?.turn !== 0 || done === 0) return null;
  return done >= ENOUGH ? 'all' : 'part';
}

/**
 * Says what each planting asks for, and at which turn, in line with the way in which `pour` will
 * share it out. A soak that was begun earlier today is finished before the next one gets any, so what
 * it still lacks comes along with that one, although the plants could wait for it by now.
 */
function askFor(
  wants: readonly { day: ColumnDay; water: PlantingWater }[],
  litresOf: (mm: number, day: ColumnDay) => number,
): void {
  const inOrder = wants
    .filter(({ day, water }) => {
      const isBegun = (day.soak?.turn ?? null) !== null;
      return isBegun || isDue(water.state) || isThirsty(day, day);
    })
    .map(({ day, water }) => {
      const { mm, done } = soakLeft(day);
      const canWait = done > 0 && lastsFor(day, day) > 1;
      return { water, turn: turnAt(day, day), litres: litresOf(mm, day), done, canWait };
    })
    .sort((a, b) => a.turn - b.turn || Number(b.canWait) - Number(a.canWait));
  if (inOrder.every(({ canWait, done }) => canWait && done >= ENOUGH)) return;
  let begun: PlantingWater[] = [];
  let lastDrops = 0;
  for (const { water, litres, done, canWait } of inOrder) {
    if (canWait && done >= ALL_BUT_DROPS) {
      lastDrops += litres;
      continue;
    }
    water.needLitres = litres + lastDrops;
    lastDrops = 0;
    if (canWait) begun.push(water);
    else {
      for (const other of begun) other.turn = water.turn;
      begun = [];
    }
  }
}

interface Run {
  whole: Column;
  patches: Column[];
  conditions: Conditions[];
  watered: { litres: number; mm: number }[];
  /** The last check on each day the user felt the soil. */
  checks: Map<ISODate, SoilCheck['state']>;
  /** The last day up to today when the state was known for sure, not carried forward. */
  lastSure: number | null;
}

function simulate(
  { days, today, todayIndex, timeZone }: Timeline,
  input: Pick<BedWaterInput, keyof BedRecords | 'bed' | 'cropOf'>,
  influences: BedInfluences,
): Run {
  const { bed } = input;
  const bedM2 = Math.max(0.01, areaM2(bed.shape));
  const soil = {
    awcMmPerCm: soils[bed.soil].awcMmPerM / 100,
    depthCm: bed.soilDepthCm ?? Number.POSITIVE_INFINITY,
  };
  const surfaceOn = surfaceHistory(bed, input.amendments ?? []);
  const patches = patchesOf(bed, input.plantings, input.cropOf, today, input);
  const events = new Map<ISODate, (WateringEvent | SoilCheck)[]>();
  for (const e of [...(input.waterings ?? []), ...(input.soilChecks ?? [])]
    .filter((e) => e.bedId === bed.id && e.date <= today)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))) {
    events.set(e.date, [...(events.get(e.date) ?? []), e]);
  }

  const whole = newColumn(null);
  const columns = new Map<Patch, Column>();
  const run: Omit<Run, 'patches'> = {
    whole,
    conditions: [],
    watered: [],
    checks: new Map(),
    lastSure: null,
  };
  let lastWetting = Number.NEGATIVE_INFINITY;
  let crowd: Patch[] = [];
  let shares: number[] = [];

  for (const [index, weather] of days.entries()) {
    const conditions = conditionsFor({
      weather,
      bed,
      surface: surfaceOn(weather.date),
      around: influenceOn(influences, weather.date),
      roof: influences.roof,
    });
    run.conditions.push(conditions);
    const logged = events.get(weather.date) ?? [];

    const present = presentOn(patches, weather.date);
    if (present.length !== crowd.length || present.some((p, i) => p !== crowd[i])) {
      crowd = present;
      shares = ownShares(present);
    }
    const growing = present.map((patch, i) => {
      const column = columns.get(patch) ?? newColumn(patch, whole);
      columns.set(patch, column);
      const demand = cropDemand(patch, weather.date);
      const share = shares[i] ?? 0;
      return { column, demand, share, pouredOnM2: share * demand.wetted * bedM2 };
    });
    // Watering goes on the plants. Only an empty bed is watered all over.
    const targetM2 =
      growing.length > 0 ? growing.reduce((sum, { pouredOnM2 }) => sum + pouredOnM2, 0) : bedM2;
    const usefulMm = (event: WateringEvent) => (event.litres * EFFICIENCY[event.method]) / targetM2;
    const litres = logged.reduce((sum, e) => sum + ('litres' in e ? e.litres : 0), 0);
    const mm = logged.reduce((sum, e) => sum + ('litres' in e ? usefulMm(e) : 0), 0);
    run.watered.push({ litres, mm });

    const isWetted =
      conditions.reaching(weather.rainMm).rootsMm > 0 ||
      (present.length === 0 && mm >= LIGHT_RAIN_MM);
    if (isWetted) lastWetting = index;
    const isDamp = index - lastWetting < 3;
    const active = [
      { column: whole, demand: wholeBedDemand(growing, isDamp), pouredOnM2: bedM2 },
      ...growing,
    ];
    if (index === 0) for (const { column } of active) column.easy = startsAt(weather.date);
    for (const { column, demand, pouredOnM2 } of active) {
      startDay(column, index, demand, soil, pouredOnM2, conditions);
    }

    let letIn = 0;
    /** Lets in the day's rain up to a total. */
    const rainTo = (totalMm: number) => {
      if (totalMm <= letIn) return;
      const [before, after] = [conditions.reaching(letIn), conditions.reaching(totalMm)];
      const soilMm = after.soilMm - before.soilMm;
      const rootsMm = after.rootsMm - before.rootsMm;
      for (const { column } of active) soakIn(column, { soilMm, rootsMm });
      letIn = totalMm;
    };
    const targets = growing.length > 0 ? growing.map((g) => g.column) : [whole];
    for (const event of logged) {
      rainTo(fallenBefore(event, weather, index === todayIndex, timeZone));
      if ('state' in event) {
        for (const { column } of active) applyCheck(column, event.state);
        run.checks.set(event.date, event.state);
        run.lastSure = index;
      } else {
        const useful = event.litres * EFFICIENCY[event.method];
        pour(targets, useful);
        if (growing.length > 0) pour([whole], useful);
      }
    }
    rainTo(index <= todayIndex ? weather.fallenMm : weather.rainMm);
    for (const { column } of active) endDay(column);
    if (index === todayIndex) {
      // Rain that is likely later today is in the soil by tomorrow.
      rainTo(weather.rainMm);
      for (const { column } of active) noteForecast(column);
    }

    // A drenching settles the question, whatever was there before.
    const isFull = active.every(({ column }) => (column.days.at(-1)?.easy ?? 1) < 0.02);
    if (index <= todayIndex && isFull) run.lastSure = index;
  }
  for (const column of columns.values()) countDown(column);
  return { ...run, patches: [...columns.values()] };
}

/** The rain that had already fallen that day when something was logged. */
function fallenBefore(
  event: WateringEvent | SoilCheck,
  { date, fallenMm, fallenByHourMm }: DayWeather,
  isToday: boolean,
  timeZone: string,
): number {
  const hour = hourOn(date, event.createdAt, timeZone);
  if (hour !== null && fallenByHourMm) {
    return fallenByHourMm.slice(0, hour).reduce((a, b) => a + b, 0);
  }
  // With no telling, a "dry" just now is right about now. On a day gone by, the rain came after it,
  // because soil that has had a soaking does not feel dry.
  const isDry = 'state' in event && event.state === 'dry';
  return isDry && !isToday ? 0 : fallenMm;
}

/** With no history: full after winter, part-way dry otherwise (docs/03-architecture.md §4.6). */
function startsAt(date: ISODate): number {
  const month = monthOf(date);
  return month >= 11 || month <= 3 ? 0 : 0.6;
}

function dayAt(column: Column, index: number): ColumnDay | undefined {
  const first = column.days[0]?.index ?? 0;
  return column.days[index - first];
}

function plantingWater(column: Column, now: ColumnDay): PlantingWater {
  const { id, cropId } = (column.patch as Patch).planting;
  const { young, leaveDry, priority, wetted } = now.demand;
  return {
    plantingId: id,
    cropId,
    state: stateOf(now),
    dryness: now.dryness,
    daysUntilWater: now.daysUntilWater,
    young,
    leaveDry,
    priority,
    turn: turnOf(priority, lastsFor(now, now)),
    served: servedOf(now),
    areaM2: now.areaM2,
    wetted,
    needLitres: 0,
  };
}

function stateOf({ dryness, daysUntilWater, demand }: ColumnDay): WaterState {
  if (dryness < WET_BELOW) return 'wet';
  if (demand.leaveDry) return 'fine';
  if (dryness >= 1) return 'today';
  const wait = daysUntilWater ?? Number.POSITIVE_INFINITY;
  // What can do without is not worth a word until the day before.
  const isNear = !isPatient(demand) && dryness >= SOON_FROM && wait <= SOON_WITHIN_DAYS;
  return wait <= 1 || isNear ? 'soon' : 'fine';
}

/** The state of whatever was neediest on a day. An empty bed is only ever Wet or Fine. */
function stateAt({ whole, patches }: Run, index: number): WaterState {
  const states = patches.flatMap((column) => {
    const day = dayAt(column, index);
    return day && !day.demand.leaveDry ? [stateOf(day)] : [];
  });
  if (states.length > 0) return states.reduce((a, b) => (URGENCY[b] > URGENCY[a] ? b : a));
  return (dayAt(whole, index) as ColumnDay).dryness < WET_BELOW ? 'wet' : 'fine';
}

/** The state on another day, for the date scrubber. Null for days beyond those worked out. */
export const stateOn = (water: BedWater, date: ISODate): WaterState | null =>
  water.series.find((d) => d.date === date)?.state ?? null;

function confidence(daysSinceSure: number | null, missingDays: number): BedWater['confidence'] {
  const levels = ['low', 'medium', 'high'] as const;
  const age = daysSinceSure ?? Number.POSITIVE_INFINITY;
  let level = age <= 10 ? 2 : age <= 28 ? 1 : 0;
  if (missingDays > 2) level -= 1;
  return levels[Math.max(0, level)] ?? 'low';
}
