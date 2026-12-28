/** The first frost ahead that would harm something growing on the plot. */
import { addDays, daysBetween, monthOf } from '../dates';
import { type FrostNight, frostOutlook, isHarmedBy } from '../frost';
import {
  type Expectation,
  expectationOf,
  isInBed,
  isPerennial,
  methodOf,
  statusOf,
  withVariety,
} from '../schedule';
import { isPlantedDormant } from '../schedule/crop';
import type { Crop, ISODate } from '../types';
import type { PlotTime } from '../weather';
import type { Placed, PlotOutlook } from './gather';

export interface PlantAtRisk {
  plantingId: string;
  crop: Crop;
  bedId?: string | undefined;
  /** Out in its pots by day, so it can come in for the night. */
  isHardeningOff: boolean;
}

export interface FrostWatch {
  /** For the `TaskState` that says it has been dealt with. Each look at a night has its own. */
  key: string;
  night: FrostNight;
  /** `last-night` is the frost to look at in the morning. `tonight` cannot wait. */
  when: 'last-night' | 'tonight' | 'later';
  /** 0 is tonight, 1 is tomorrow night. */
  nightsAway: number;
  /** Too far ahead for the forecast to be relied on. */
  isUnsure: boolean;
  plants: PlantAtRisk[];
}

const KEYS: Record<FrostWatch['when'], string> = {
  later: 'alert:frost-ahead',
  tonight: 'alert:frost',
  'last-night': 'alert:frost-after',
};

/**
 * From this many nights ahead a frost is only possible. In the Met Office's own check of the winter
 * of 2025 to 2026, 83% of its night minimums were within 2 °C a day ahead, and 58% five days ahead
 * (research 03 §4.4). It gives no figure for the days between. A straight line puts it at
 * about 70% three days ahead, so there nearly one night in three is out by more than 2 °C.
 */
const UNSURE_NIGHTS = 3;
/** A frost is at its worst about dawn. */
const DAWN_HOUR = 6;
/** Seedlings are up in about a week, for a crop that does not say. */
const UP_DAYS = 7;
/** Tender crops go on for as long as the weather lets them, which may be longer than planned. */
const LINGERS_DAYS = 28;

/** The morning on which tonight ends. Until dawn it is still the night that began yesterday. */
export const endOfTonight = ({ date, hour }: PlotTime): ISODate =>
  hour < DAWN_HOUR ? date : addDays(date, 1);

/** Every night in the forecast with a frost that would harm what is out, soonest first. */
export function frostRisks(plantings: readonly Placed[], outlook: PlotOutlook): FrostWatch[] {
  const { weather, today, hour = 12, frostSettings } = outlook;
  if (!weather) return [];
  const nights = frostOutlook(weather, today, {
    hour,
    ...(frostSettings && { frost: frostSettings }),
  });
  const tonight = endOfTonight({ date: today, hour });
  return nights.flatMap((night): FrostWatch[] => {
    const plants = plantsAtRisk(plantings, night);
    if (plants.length === 0) return [];
    const nightsAway = daysBetween(tonight, night.date);
    const when = nightsAway < 0 ? 'last-night' : nightsAway > 0 ? 'later' : 'tonight';
    const isUnsure = nightsAway >= UNSURE_NIGHTS;
    return [{ key: `${KEYS[when]}:${night.date}`, night, plants, when, nightsAway, isUnsure }];
  });
}

/**
 * The frost to speak of: tonight's, or else the first one. Null when there is none. One that has
 * been dealt with makes way for a later one only if that would harm something else, because whoever
 * has the fleece ready for Saturday has it ready for Sunday.
 */
export function frostWatch(
  risks: readonly FrostWatch[],
  isDealtWith: (key: string) => boolean = () => false,
): FrostWatch | null {
  const seenTo = new Set<string>();
  const open = risks.filter(({ key, when, plants }) => {
    if (isDealtWith(key)) {
      if (when !== 'last-night') for (const plant of plants) seenTo.add(plant.plantingId);
      return false;
    }
    return when !== 'later' || plants.some((plant) => !seenTo.has(plant.plantingId));
  });
  return open.find(({ when }) => when === 'tonight') ?? open[0] ?? null;
}

type ColdNight = Pick<FrostNight, 'date' | 'tMinC'>;

/** What a night as cold as this would harm. */
export const plantsAtRisk = (plantings: readonly Placed[], night: ColdNight): PlantAtRisk[] =>
  plantings.flatMap((placed) => atRisk(placed, night) ?? []);

function atRisk({ planting, cover, ctx }: Placed, night: ColdNight): PlantAtRisk | null {
  const { crop, variety, today } = ctx;
  const status = statusOf(planting, today, crop, variety);
  if (status === 'failed' || status === 'cleared') return null;
  const e = expectationOf(planting, ctx);
  const isHardeningOff = status === 'hardening' && !isInBed(e);
  const isOut = isHardeningOff || isUpInBed(planting.methodId, crop, e, night.date);
  const grown = withVariety(crop, variety);
  if (!isOut || !isHarmedBy(night, grown, isHardeningOff ? 'open' : cover)) return null;
  return { plantingId: planting.id, crop, bedId: planting.bedId ?? undefined, isHardeningOff };
}

/** Whether there are leaves above ground on that day, and the plants have not come to their end. */
export function isUpInBed(
  methodId: Placed['planting']['methodId'],
  crop: Crop,
  e: Expectation,
  on: ISODate,
): boolean {
  if (!isInBed(e) || e.lapsed) return false;
  // Perennials that a frost can harm have died back by the winter.
  if (isPerennial(crop) && (monthOf(on) === 12 || monthOf(on) <= 2)) return false;
  const last = e.get('lastHarvest') ?? e.get('firstHarvest') ?? e.get('clear');
  if (!isPerennial(crop) && last && addDays(last.expected.to, LINGERS_DAYS) < on) return false;
  const shows = showsFrom(methodId, crop, e);
  return shows === null || shows <= on;
}

/** The first day with leaves above ground. Null when it was there before the app was. */
export function showsFrom(
  methodId: Placed['planting']['methodId'],
  crop: Crop,
  e: Expectation,
): ISODate | null {
  const [out, sown] = [e.get('plantOut'), e.get('sowDirect')];
  const went = (out ?? sown)?.expected.from;
  if (!went) return null;
  const showsAtOnce = out !== undefined && !isPlantedDormant(methodId);
  const daysToShow = methodOf(crop, methodId).germinationDays?.[0] ?? UP_DAYS;
  return addDays(went, showsAtOnce ? 0 : daysToShow);
}
