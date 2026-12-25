/** Harvest jobs that go by the forecast instead of the plan. */
import { daysBetween } from '../dates';
import { formatRange } from '../reasons/format';
import { later } from '../schedule/anchors';
import type { HarvestForecast, Task } from '../types';

/** What is expected of each planting and tree, by its id. `plotForecasts` in `forecast` makes it. */
export type Forecasts = ReadonlyMap<
  string,
  Pick<HarvestForecast, 'firstHarvest' | 'lastHarvest' | 'driftDays'>
>;

/** Less than this is no news. */
const NOTABLE_DAYS = 7;
/** A forecast that is further away than this is about another year. */
const SAME_SEASON_DAYS = 120;

/** The job for the first picking, moved to when that is likely now. Every other job stays as it is. */
export function asForeseen(task: Task, forecasts: Forecasts): Task {
  const { plantingId, treeId, action, key } = task;
  const forecast = forecasts.get(plantingId ?? treeId ?? '');
  const isFirst =
    task.kind === 'harvest' &&
    // What is there for good has a job for each season, without a stage.
    ((action && 'stage' in action && action.stage === 'firstHarvest') || /:harvest:/.test(key));
  if (!forecast || !isFirst) return task;
  const { firstHarvest: first, lastHarvest: last, driftDays: days } = forecast;
  if (Math.abs(daysBetween(task.window.from, first.from)) > SAME_SEASON_DAYS) return task;
  const reasons = task.reasons.filter(({ kind }) => kind !== 'season' && kind !== 'drift');
  return {
    ...task,
    window: { from: first.from, to: later(last.to, first.to) },
    reasons: [
      ...reasons,
      { kind: 'season', note: `First harvest expected ${formatRange(first)}` },
      ...(plantingId && Math.abs(days) >= NOTABLE_DAYS
        ? [{ kind: 'drift' as const, days, plantingId }]
        : []),
    ],
  };
}
