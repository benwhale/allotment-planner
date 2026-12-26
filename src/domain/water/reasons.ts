/** The facts behind a bed's water state, most telling first. */
import { daysBetween } from '../dates';
import type { ISODate, Reason, SoilCheck } from '../types';
import type { ColumnDay, Conditions } from './column';
import type { DayWeather, Timeline } from './timeline';
import { priorityWords } from './words';

/** Rain worth mentioning in a forecast. */
const NOTABLE_RAIN_MM = 2;
const NOTABLE_PROB_PCT = 40;
const LOOK_AHEAD_DAYS = 3;
/** Tree roots that take less than this are not worth a mention. */
const NOTABLE_SHARE_PCT = 5;

export function waterReasons(input: {
  timeline: Timeline;
  dayAt: (index: number) => ColumnDay;
  cropId: string | undefined;
  /** Whether the bed wants water. Only then does it matter who needs it most. */
  isAsking: boolean;
  conditions: Conditions[];
  watered: { litres: number; mm: number }[];
  checks: Map<ISODate, SoilCheck['state']>;
  isGuess: boolean;
}): Reason[] {
  const { timeline, dayAt, conditions, watered, checks } = input;
  const { days, today, todayIndex } = timeline;
  const from = windowStart(input.dayAt, todayIndex);
  const span = todayIndex - from + 1;
  const indexes = Array.from({ length: span }, (_, i) => from + i);
  const total = (of: (index: number) => number) => indexes.reduce((sum, i) => sum + of(i), 0);
  const reasons: Reason[] = [];

  const checked = [...checks].filter(([date]) => daysBetween(date, today) < span).at(-1);
  if (checked) reasons.push({ kind: 'soil-check', date: checked[0], state: checked[1] });

  const lastWatered = indexes.findLast((i) => (watered[i]?.litres ?? 0) > 0);
  if (lastWatered !== undefined) {
    reasons.push({
      kind: 'watered',
      litres: Math.round(watered[lastWatered]?.litres ?? 0),
      date: (days[lastWatered] as DayWeather).date,
    });
  }

  const now = conditions[todayIndex] as Conditions;
  if (now.shelter) reasons.push({ kind: 'cover', cover: now.shelter });
  else reasons.push({ kind: 'rain', mm: round1(total((i) => days[i]?.fallenMm ?? 0)), days: span });

  const cropMm = total((i) => dayAt(i).cropMm);
  reasons.push({ kind: 'et', mm: round1(cropMm), days: span });

  const byTree = new Map<string, { kind: 'tree' | 'hedge'; mm: number }>();
  for (const i of indexes) {
    const { treeMm: wantedMm = 0, trees = [] } = conditions[i] ?? {};
    const got = wantedMm > 0 ? dayAt(i).treeMm / wantedMm : 0;
    for (const t of trees) {
      byTree.set(t.id, { kind: t.kind, mm: (byTree.get(t.id)?.mm ?? 0) + t.mm * got });
    }
  }
  const allMm = [...byTree.values()].reduce((sum, t) => sum + t.mm, cropMm);
  for (const [id, { kind, mm }] of [...byTree].sort((a, b) => b[1].mm - a[1].mm)) {
    // The tree's part of all the water that went.
    const sharePct = Math.round((100 * mm) / Math.max(0.1, allMm));
    if (sharePct < NOTABLE_SHARE_PCT) continue;
    reasons.push(kind === 'tree' ? { kind, treeId: id, sharePct } : { kind, areaId: id, sharePct });
  }

  if (now.surface.mulch !== 'none') reasons.push({ kind: 'mulch' });

  const { because } = dayAt(todayIndex).demand.priority;
  if (input.cropId && because && input.isAsking) {
    reasons.push({
      kind: 'critical-stage',
      cropId: input.cropId,
      stage: priorityWords(because),
    });
  }

  const rain = days
    .slice(todayIndex, todayIndex + LOOK_AHEAD_DAYS)
    .find(
      (d) =>
        d.forecast &&
        d.forecast.rainMm >= NOTABLE_RAIN_MM &&
        d.forecast.probPct >= NOTABLE_PROB_PCT,
    );
  if (rain?.forecast && !now.shelter) {
    const { rainMm, probPct } = rain.forecast;
    reasons.push({ kind: 'forecast-rain', mm: round1(rainMm), date: rain.date, probPct });
  }

  if (input.isGuess) reasons.push({ kind: 'model-reset' });
  return reasons;
}

/** On the scale of `BedWater.dryness`: as good as full, and half-way to needing water. */
const PLENTY = 0.05;
const COMFORTABLE = 0.5;

/**
 * Looks back to when there was last plenty, but always over at least a week, so that the rain that
 * filled it is in view, and over no more than a fortnight. A bed that was short of water by then
 * already can use no more than falls on it. Rain and use would come out the same, which explains
 * nothing, so there it goes back to when the bed was last comfortable.
 */
function windowStart(dayAt: (index: number) => ColumnDay, todayIndex: number): number {
  const lastDayWith = (isMoist: (dryness: number) => boolean) => {
    let index = todayIndex;
    while (index >= 0 && !isMoist(dayAt(index).dryness)) index--;
    return index;
  };
  const fortnight = Math.max(0, todayIndex - 13);
  let start = lastDayWith((dryness) => dryness <= PLENTY) + 1;
  if (start < fortnight) {
    const wasShort = dayAt(fortnight).dryness > 1;
    const comfortable = lastDayWith((dryness) => dryness <= COMFORTABLE) + 1;
    start = wasShort ? Math.min(fortnight, comfortable) : fortnight;
  }
  return Math.max(0, Math.min(todayIndex - 6, start));
}

const round1 = (n: number) => Math.round(n * 10) / 10;
