/** The jobs as paper or a calendar has them, which nobody asks again tomorrow. */
import { capital } from '../reasons';
import { coversToHave } from '../schedule';
import { later } from '../schedule/anchors';
import type { ISODate, Task } from '../types';
import {
  type Placed,
  type PlotOutlook,
  type PlotRecords,
  placePlantings,
  plotTasks,
} from './gather';

const WAIT = 'Wait to ';
/** Today has a job that waits, for the weather or another crop, under a key of its own. */
export const WAITING = ':wait';

/**
 * All the jobs, without the weather, which says nothing about a day that is weeks away. What goes in
 * among another crop has to wait until that is large enough. Today says so when the time comes. Here
 * it has the day from which it can be done.
 */
export function foretoldTasks(
  records: PlotRecords,
  outlook: Omit<PlotOutlook, 'weather' | 'hour'>,
): Task[] {
  const hosted = new Map(
    placePlantings(records, outlook).flatMap(({ planting, ctx }) =>
      ctx.company?.from ? [[planting.id, { from: ctx.company.from, ctx }] as const] : [],
    ),
  );
  return plotTasks(records, outlook).map((task) => notBefore(task, hosted));
}

function notBefore(
  task: Task,
  hosted: ReadonlyMap<string, { from: ISODate; ctx: Placed['ctx'] }>,
): Task {
  const stage = task.action && 'stage' in task.action && task.action.stage;
  const guest = hosted.get(task.plantingId ?? '');
  if (!guest || (stage !== 'sowDirect' && stage !== 'plantOut')) return task;
  const from = later(task.window.from, guest.from);
  const on = { ...task, window: { from, to: later(task.window.to, from) } };
  if (task.kind !== 'wait') return on;
  return {
    ...on,
    // While it waits its reasons are only about that.
    reasons: [...task.reasons, ...coversToHave(stage, guest.ctx)],
    key: task.key.endsWith(WAITING) ? task.key.slice(0, -WAITING.length) : task.key,
    kind: stage === 'sowDirect' ? 'sow-direct' : 'plant-out',
    title: task.title.startsWith(WAIT) ? capital(task.title.slice(WAIT.length)) : task.title,
  };
}
