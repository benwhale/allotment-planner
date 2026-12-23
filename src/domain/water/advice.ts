/** Whether to water now or leave it to the rain (research 03 §2.4). */
import type { ISODate, Reason } from '../types';
import type { BedWater } from './bed-water';
import type { Timeline } from './timeline';

export interface WateringAdvice {
  /**
   * `water`: do it. `hold-off`: enough rain is likely. `maybe-rain`: rain may come, so only the
   * plants that cannot wait. `none`: nothing to do.
   */
  action: 'none' | 'water' | 'hold-off' | 'maybe-rain';
  /** The rain that the advice rests on. */
  rain?: { mm: number; date: ISODate; probPct: number };
  /** Why rain is ignored for this bed, when it is. */
  cannotWait?: 'young' | 'covered';
  reasons: Reason[];
}

const LIKELY = 70;
const POSSIBLE = 40;
/** Rain has to bring at least this share of what the bed is short of. */
const ENOUGH_SHARE = 0.6;
/** Past this the crop is suffering, and a forecast is not a drink. */
const TOO_DRY_TO_WAIT = 1.3;
/** Rain is waited for over the next two days. */
const WAIT_DAYS = 2;
const MIN_USEFUL_MM = 2;

export function wateringAdvice(water: BedWater, timeline: Timeline): WateringAdvice {
  const { reasons } = water;
  if (!water.planted || (water.state !== 'soon' && water.state !== 'today')) {
    return { action: 'none', reasons };
  }
  const isCovered = reasons.some((r) => r.kind === 'cover');
  const isYoung = water.plantings.some((p) => p.young && p.state !== 'fine' && p.state !== 'wet');
  if (isCovered || isYoung) {
    return { action: 'water', cannotWait: isCovered ? 'covered' : 'young', reasons };
  }

  // Back to comfortable, not to full: a bed that rain half fills is not in need any more.
  const shortMm = Math.max(MIN_USEFUL_MM, water.depletionMm - 0.25 * water.rawMm);
  const coming = timeline.days
    .slice(timeline.todayIndex + 1, timeline.todayIndex + 1 + WAIT_DAYS)
    .flatMap((d) => (d.forecast ? [{ date: d.date, ...d.forecast }] : []))
    .filter((d) => d.rainMm >= MIN_USEFUL_MM);
  const wettest = coming.reduce<(typeof coming)[number] | null>(
    (best, d) => (!best || d.rainMm * d.probPct > best.rainMm * best.probPct ? d : best),
    null,
  );
  if (!wettest) return { action: 'water', reasons };

  const mm = coming.reduce((sum, d) => sum + d.rainMm, 0);
  const rain = { mm: Math.round(mm), date: wettest.date, probPct: wettest.probPct };
  const isEnough = mm >= ENOUGH_SHARE * shortMm;
  if (isEnough && wettest.probPct >= LIKELY && water.dryness < TOO_DRY_TO_WAIT) {
    return { action: 'hold-off', rain, reasons };
  }
  if (isEnough && wettest.probPct >= POSSIBLE) return { action: 'maybe-rain', rain, reasons };
  return { action: 'water', reasons };
}
