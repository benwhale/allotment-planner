/**
 * The daily soil-water balance of a bed (docs/03-architecture.md §5.3, research 03 §2.2).
 *
 * A bed is worked out as columns of soil: one for the bed as a whole and one for each planting in
 * it, because lettuces beside parsnips run dry long before the parsnips do. Every column loses
 * water to its crop and to nearby tree roots, and gains it from rain and watering. The bed's
 * headline is that of its neediest planting. "Now" means the end of today, so a bed that will run
 * short this afternoon already says so in the morning.
 */
import { soils } from '../../data/tables/soil';
import { monthOf } from '../dates';
import { areaM2 } from '../geometry';
import { type BedInfluences, influenceOn, NO_INFLUENCES } from '../influences';
import type {
  Amendment,
  Bed,
  ISODate,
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
  EFFICIENCY,
  missingMm,
  newColumn,
  passDay,
  pour,
} from './column';
import { type CropLookup, cropDemand } from './crop-demand';
import { type Patch, patchesOf, presentOn, wholeBedDemand } from './patches';
import { waterReasons } from './reasons';
import { surfaceHistory } from './surface';
import { buildTimeline, type DayWeather, type Timeline } from './timeline';

/** What the user sees: Wet, Fine, Water soon, Water today. */
export type WaterState = 'wet' | 'fine' | 'soon' | 'today';

export interface PlantingWater {
  plantingId: string;
  cropId: string;
  state: WaterState;
  /** 0 = the soil holds all it can, 1 = growth is about to suffer. Can go above 1. */
  dryness: number;
  daysUntilWater: number | null;
  /** In its first fortnight, when the top few centimetres matter most. */
  young: 'sown' | 'planted' | null;
  areaM2: number;
}

export interface WaterDay {
  date: ISODate;
  when: 'past' | 'today' | 'forecast';
  /** Rain counted, before trees and covers took their share. */
  rainMm: number;
  rainSource: DayWeather['source'];
  wateredMm: number;
  wateredLitres: number;
  /** Used by the crop, bare soil and tree roots together. */
  usedMm: number;
  /** At the end of the day: 0 = full, 1 = water needed. */
  dryness: number;
  /** Set on days when the user felt the soil. */
  soilCheck?: SoilCheck['state'];
}

export interface BedWater {
  bedId: string;
  date: ISODate;
  state: WaterState;
  /** False when nothing is in the ground: the bed can be dry but never asks for water. */
  planted: boolean;
  /** 0 = the soil holds all it can, 1 = growth is about to suffer. Can go above 1. */
  dryness: number;
  /** Share of the water within reach of the roots that is still there. For drawing soil tone. */
  fill: number;
  depletionMm: number;
  tawMm: number;
  rawMm: number;
  /** Whole days until something needs water: 0 = today, null = not within `horizonDays`. */
  daysUntilWater: number | null;
  horizonDays: number;
  /** Litres to pour when the bed is due a watering, otherwise 0. */
  needLitres: number;
  /** Litres for a good soak now: enough to fill the soil, up to one session's worth. */
  soakLitres: number;
  /** The ground that gets watered: the planted part, or all of an empty bed. */
  wateredAreaM2: number;
  /** Neediest first. */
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
  horizonDays?: number;
}

/** Null when there is no recent weather to work from. */
export function computeBedWater(input: BedWaterInput): BedWater | null {
  const timeline = buildTimeline(input);
  return timeline && bedWaterOver(timeline, input);
}

/** The most to ask for in one go. More is a chore and starts to run straight through. */
export const MAX_SOAK_MM = 25;

const WET_BELOW = 0.25;
const SOON_FROM = 0.7;
/** With a slow forecast, a bed that is part-way there can wait to be mentioned. */
const SOON_WITHIN_DAYS = 5;
const URGENCY: Record<WaterState, number> = { wet: 0, fine: 1, soon: 2, today: 3 };

/** As `computeBedWater`, for a timeline that several beds share. */
export function bedWaterOver(
  timeline: Timeline,
  input: Omit<BedWaterInput, 'weather' | 'rainReadings' | 'today' | 'horizonDays'>,
): BedWater {
  const { bed, influences = NO_INFLUENCES, method = 'can' } = input;
  const { days, today, todayIndex } = timeline;
  const run = simulate(timeline, input, influences);

  const present = run.patches
    .filter((c) => c.days.some((d) => d.index === todayIndex))
    .map((column) => ({ column, water: plantingWater(column, todayIndex) }))
    .sort(
      (a, b) =>
        URGENCY[b.water.state] - URGENCY[a.water.state] || b.water.dryness - a.water.dryness,
    );
  const neediest = present[0];
  const lead = neediest?.column ?? run.whole;
  const now = dayAt(lead, todayIndex) as ColumnDay;
  const state = neediest?.water.state ?? (now.dryness < WET_BELOW ? 'wet' : 'fine');

  const targets = neediest ? present.map((p) => p.column) : [run.whole];
  const soakLitres =
    targets.reduce((sum, c) => {
      const mm = missingMm(dayAt(c, todayIndex) as ColumnDay);
      return sum + Math.min(MAX_SOAK_MM, mm) * c.areaM2;
    }, 0) / EFFICIENCY[method];
  const waits = present.flatMap((p) => p.water.daysUntilWater ?? []);

  const series = days.map((weather, index): WaterDay => {
    // Before the neediest planting went in, the bed as a whole tells the story.
    const day = dayAt(lead, index) ?? (dayAt(run.whole, index) as ColumnDay);
    const soilCheck = run.checks.get(weather.date);
    return {
      date: weather.date,
      when: index < todayIndex ? 'past' : index === todayIndex ? 'today' : 'forecast',
      rainMm: weather.rainMm,
      rainSource: weather.source,
      wateredMm: run.watered[index]?.mm ?? 0,
      wateredLitres: run.watered[index]?.litres ?? 0,
      usedMm: day.cropMm + (run.conditions[index]?.treeMm ?? 0) * day.treeShare,
      dryness: day.dryness,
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
    fill: 1 - (now.demand.young ? Math.max(now.deep, now.top) : now.deep),
    depletionMm: now.deep * now.tawMm,
    tawMm: now.tawMm,
    rawMm: now.rawMm,
    daysUntilWater: waits.length > 0 ? Math.min(...waits) : null,
    horizonDays: days.length - 1 - todayIndex,
    needLitres: state === 'soon' || state === 'today' ? soakLitres : 0,
    soakLitres,
    wateredAreaM2: targets.reduce((sum, c) => sum + c.areaM2, 0),
    plantings: present.map((p) => p.water),
    series,
    reasons: waterReasons({
      timeline,
      dayAt: (index) => dayAt(lead, index) ?? (dayAt(run.whole, index) as ColumnDay),
      cropId: lead.patch?.planting.cropId,
      conditions: run.conditions,
      watered: run.watered,
      checks: run.checks,
      isGuess: run.lastSure === null && (timeline.afterGap || todayIndex < 21),
    }),
    confidence: confidence(run.lastSure === null ? null : todayIndex - run.lastSure, missingDays),
    missingDays,
  };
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
  { days, today, todayIndex }: Timeline,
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
  const patches = patchesOf(bed, input.plantings, input.cropOf);
  const events = new Map<ISODate, (WateringEvent | SoilCheck)[]>();
  for (const e of [...(input.waterings ?? []), ...(input.soilChecks ?? [])]
    .filter((e) => e.bedId === bed.id && e.date <= today)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))) {
    events.set(e.date, [...(events.get(e.date) ?? []), e]);
  }

  const whole = newColumn(null, bedM2);
  const columns = new Map<Patch, Column>();
  const run: Omit<Run, 'patches'> = {
    whole,
    conditions: [],
    watered: [],
    checks: new Map(),
    lastSure: null,
  };
  let lastWetting = Number.NEGATIVE_INFINITY;

  for (const [index, weather] of days.entries()) {
    const conditions = conditionsFor({
      weather,
      bed,
      surface: surfaceOn(weather.date),
      around: influenceOn(influences, weather.date),
      roof: influences.roof,
    });
    run.conditions.push(conditions);
    if (conditions.rainToRootsMm > 0) lastWetting = index;

    const growing = presentOn(patches, weather.date).map((patch) => {
      let column = columns.get(patch);
      if (!column) {
        column = newColumn(patch, patch.share * bedM2, whole);
        columns.set(patch, column);
      }
      return {
        column,
        share: patch.share,
        demand: cropDemand(patch.planting, patch.crop, patch.spell, weather.date),
      };
    });
    const active = [
      { column: whole, demand: wholeBedDemand(growing, index - lastWetting < 3) },
      ...growing,
    ];
    if (index === 0) {
      for (const { column, demand } of active) column.deep = startShare(weather.date, demand);
    }
    for (const { column, demand } of active) passDay(column, index, demand, soil, conditions);

    // Watering goes on the plants. Only an empty bed is watered all over.
    const targets = growing.length > 0 ? growing.map((g) => g.column) : [whole];
    const targetM2 = targets.reduce((sum, c) => sum + c.areaM2, 0);
    let litres = 0;
    let mm = 0;
    for (const event of events.get(weather.date) ?? []) {
      if ('state' in event) {
        for (const { column } of active) applyCheck(column, event.state);
        run.checks.set(event.date, event.state);
        run.lastSure = index;
        continue;
      }
      const useful = event.litres * EFFICIENCY[event.method];
      pour(targets, useful);
      if (growing.length > 0) pour([whole], useful);
      litres += event.litres;
      mm += useful / targetM2;
    }
    run.watered.push({ litres, mm });
    // A drenching fills the soil whatever was there before.
    if (index <= todayIndex && active.every(({ column }) => column.deep < 0.02)) {
      run.lastSure = index;
    }
  }
  return { ...run, patches: [...columns.values()] };
}

/** With no history: full after winter, a little dry otherwise (docs/03-architecture.md §4.6). */
function startShare(date: ISODate, { depletionP }: { depletionP: number }): number {
  const month = monthOf(date);
  return month >= 11 || month <= 3 ? 0 : Math.min(0.3, 0.6 * depletionP);
}

function dayAt(column: Column, index: number): ColumnDay | undefined {
  const first = column.days[0]?.index ?? 0;
  return column.days[index - first];
}

function plantingWater(column: Column, todayIndex: number): PlantingWater {
  const patch = column.patch as Patch;
  const now = dayAt(column, todayIndex) as ColumnDay;
  const due = column.days.find((d) => d.index >= todayIndex && d.dryness >= 1);
  const daysUntilWater = due ? due.index - todayIndex : null;
  return {
    plantingId: patch.planting.id,
    cropId: patch.planting.cropId,
    state: stateOf(now.dryness, daysUntilWater),
    dryness: now.dryness,
    daysUntilWater,
    young: now.demand.young,
    areaM2: column.areaM2,
  };
}

function stateOf(dryness: number, daysUntilWater: number | null): WaterState {
  if (dryness >= 1) return 'today';
  if (dryness < WET_BELOW) return 'wet';
  const wait = daysUntilWater ?? Number.POSITIVE_INFINITY;
  return wait <= 1 || (dryness >= SOON_FROM && wait <= SOON_WITHIN_DAYS) ? 'soon' : 'fine';
}

function confidence(daysSinceSure: number | null, missingDays: number): BedWater['confidence'] {
  const levels = ['low', 'medium', 'high'] as const;
  const age = daysSinceSure ?? Number.POSITIVE_INFINITY;
  let level = age <= 10 ? 2 : age <= 28 ? 1 : 0;
  if (missingDays > 2) level -= 1;
  return levels[Math.max(0, level)] ?? 'low';
}
