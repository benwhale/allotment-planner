/** The first frost ahead that would harm something growing on the plot. */
import { addDays, monthOf } from '../dates';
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
  plants: PlantAtRisk[];
}

const KEYS: Record<FrostWatch['when'], string> = {
  later: 'alert:frost-ahead',
  tonight: 'alert:frost',
  'last-night': 'alert:frost-after',
};

/** A frost is at its worst about dawn. */
const DAWN_HOUR = 6;
/** Seedlings are up in about a week, for a crop that does not say. */
const UP_DAYS = 7;
/** Tender crops go on for as long as the weather lets them, which may be longer than planned. */
const LINGERS_DAYS = 28;

/** The morning on which tonight ends. Until dawn it is still the night that began yesterday. */
export const endOfTonight = ({ date, hour }: PlotTime): ISODate =>
  hour < DAWN_HOUR ? date : addDays(date, 1);

/** Null when no frost is forecast, or none that would harm what is out. */
export function frostWatch(
  plantings: readonly Placed[],
  { weather, today, hour = 12, frostSettings }: PlotOutlook,
): FrostWatch | null {
  if (!weather) return null;
  const nights = frostOutlook(weather, today, {
    hour,
    ...(frostSettings && { frost: frostSettings }),
  });
  const tonight = endOfTonight({ date: today, hour });
  const watches = nights.flatMap((night): FrostWatch[] => {
    const plants = plantings.flatMap((placed) => atRisk(placed, night) ?? []);
    if (plants.length === 0) return [];
    const when = night.date < tonight ? 'last-night' : night.date > tonight ? 'later' : 'tonight';
    return [{ key: `${KEYS[when]}:${night.date}`, night, plants, when }];
  });
  return watches.find(({ when }) => when === 'tonight') ?? watches[0] ?? null;
}

function atRisk({ planting, cover, ctx }: Placed, night: FrostNight): PlantAtRisk | null {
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
