/** Whether to water now or leave it to the rain (research 03 §2.4). */
import type { ISODate, Reason } from '../types';
import type { BedWater } from './bed-water';
import { LIKELY_PCT } from './timeline';

export interface WateringAdvice {
  /**
   * `water`: do it. `hold-off`: enough rain is likely. `maybe-rain`: rain may come, so only the
   * plants that cannot wait. `none`: nothing to do.
   */
  action: 'none' | 'water' | 'hold-off' | 'maybe-rain';
  /** The rain that the advice rests on: how much in all, when, and how likely all of it is. */
  rain?: { mm: number; from: ISODate; to: ISODate; probPct: number };
  /** Why rain on its way is no reason to wait, when it is not. */
  cannotWait?: 'young' | 'covered' | 'dry';
  reasons: Reason[];
}

const POSSIBLE_PCT = 40;
/** Rain has to bring at least this share of what the bed is short of. */
const ENOUGH_SHARE = 0.6;
/** Rain is waited for until the end of the day after tomorrow. */
const WAIT_DAYS = 2;
/**
 * But not by plants that would go without a fifth of their daily drink by then. This is on the scale
 * of `dryness`. For most vegetables it is the research's 1.3 times the easy water.
 */
const TOO_DRY_TO_WAIT = 1.2;
const MIN_USEFUL_MM = 2;

export function wateringAdvice(water: BedWater): WateringAdvice {
  const { reasons } = water;
  if (!water.planted || (water.state !== 'soon' && water.state !== 'today')) {
    return { action: 'none', reasons };
  }
  const isCovered = reasons.some((r) => r.kind === 'cover');
  const isYoung = water.plantings.some((p) => p.young && p.state !== 'fine' && p.state !== 'wet');
  if (isCovered || isYoung) {
    return { action: 'water', cannotWait: isCovered ? 'covered' : 'young', reasons };
  }

  const ahead = water.series.filter((d) => d.when !== 'past').slice(0, 1 + WAIT_DAYS);
  const wet = ahead.flatMap(({ date, forecast }, i) => {
    if (!forecast || forecast.rainMm < MIN_USEFUL_MM) return [];
    // Later today is soon enough for anyone. For a later day, it matters how dry the eve of it is,
    // after any rain that is likely by then.
    const eve = ahead[i - 1];
    const isInTime = !eve || (eve.drynessIfRain ?? eve.dryness) < TOO_DRY_TO_WAIT;
    return [{ date, ...forecast, isInTime }];
  });

  // Back to comfortable, not to full. Rain is a drink at once, however dry the subsoil is.
  const shortMm = Math.max(MIN_USEFUL_MM, (Math.min(1, water.dryness) - 0.25) * water.rawMm);
  /** The rain from these days, when together they bring enough. */
  const enough = (days: typeof wet): WateringAdvice['rain'] | null => {
    const mm = days.reduce((sum, d) => sum + d.rainMm, 0);
    const [first, last] = [days[0], days.at(-1)];
    if (!first || !last || mm < ENOUGH_SHARE * shortMm) return null;
    // Rain on several days is only as likely as the least likely of them.
    const probPct = Math.min(...days.map((d) => d.probPct));
    return { mm: Math.round(mm), from: first.date, to: last.date, probPct };
  };

  const likely = wet.filter((d) => d.probPct >= LIKELY_PCT);
  const sure = enough(likely.filter((d) => d.isInTime));
  if (sure) return { action: 'hold-off', rain: sure, reasons };
  if (enough(likely)) return { action: 'water', cannotWait: 'dry', reasons };
  // Rain that may not come is no help to plants that are already suffering.
  const perhaps =
    water.dryness < TOO_DRY_TO_WAIT
      ? enough(wet.filter((d) => d.isInTime && d.probPct >= POSSIBLE_PCT))
      : null;
  if (perhaps) return { action: 'maybe-rain', rain: perhaps, reasons };
  return { action: 'water', reasons };
}
