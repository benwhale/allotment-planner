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
  /** The rain that the advice rests on: how much in all, when, and how likely all of it is. */
  rain?: { mm: number; from: ISODate; to: ISODate; probPct: number };
  /** Why rain is ignored for this bed, when it is. */
  cannotWait?: 'young' | 'covered';
  reasons: Reason[];
}

const LIKELY = 70;
const POSSIBLE = 40;
/** Rain has to bring at least this share of what the bed is short of. */
const ENOUGH_SHARE = 0.6;
/** Past this the crop is suffering, and a forecast is not a drink. On the dryness scale of 0 to 2. */
const TOO_DRY_TO_WAIT = 1.15;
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

  // Back to comfortable, not to full. Rain is a drink at once, however dry the subsoil is.
  const shortMm = Math.max(MIN_USEFUL_MM, (Math.min(1, water.dryness) - 0.25) * water.rawMm);
  const coming = timeline.days
    .slice(timeline.todayIndex + 1, timeline.todayIndex + 1 + WAIT_DAYS)
    .flatMap((d) => (d.forecast ? [{ date: d.date, ...d.forecast }] : []))
    .filter((d) => d.rainMm >= MIN_USEFUL_MM);
  /** The rain from days at least this likely, when together they bring enough. */
  const enough = (likely: number) => {
    const days = coming.filter((d) => d.probPct >= likely);
    const mm = days.reduce((sum, d) => sum + d.rainMm, 0);
    const [first, last] = [days[0], days.at(-1)];
    if (!first || !last || mm < ENOUGH_SHARE * shortMm) return null;
    // Two days' rain is only as likely as the less likely of them.
    const probPct = Math.min(first.probPct, last.probPct);
    return { mm: Math.round(mm), from: first.date, to: last.date, probPct };
  };

  const sure = water.dryness < TOO_DRY_TO_WAIT ? enough(LIKELY) : null;
  if (sure) return { action: 'hold-off', rain: sure, reasons };
  const perhaps = enough(POSSIBLE);
  if (perhaps) return { action: 'maybe-rain', rain: perhaps, reasons };
  return { action: 'water', reasons };
}
