/** What the user has decided about jobs. */
import type { ISODate, Task, TaskState } from '../types';

/** The latest word on each job, by its key. Two devices can have saved one each. */
export function latestDecisions(states: readonly TaskState[]): Map<string, TaskState> {
  const latest = new Map<string, TaskState>();
  for (const state of states) {
    const known = latest.get(state.taskKey);
    if (!known || state.updatedAt >= known.updatedAt) latest.set(state.taskKey, state);
  }
  return latest;
}

/** What the warning of a pest is known by, for each planting that it is about. */
export const COVER_WARNING = 'alert:cover:';
const MESH_JOB = ':protect:mesh';

/**
 * The day on which the job of covering a planting with mesh was ticked off. The warning of the pest
 * asks for the same mesh. Null when it was not.
 */
export function meshPutOn(
  decided: ReadonlyMap<string, TaskState>,
  plantingId: string,
): ISODate | null {
  const job = decided.get(`${plantingId}${MESH_JOB}`);
  return job?.state === 'done' ? (job.doneAt ?? null) : null;
}

/** Whether the warning of a pest was answered already, which settles the job of the mesh as well. */
export const isSettledByWarning = (
  { key, plantingId }: Pick<Task, 'key' | 'plantingId'>,
  decided: ReadonlyMap<string, TaskState>,
): boolean =>
  plantingId !== undefined &&
  key.endsWith(MESH_JOB) &&
  [...decided.values()].some(
    ({ taskKey, state }) =>
      state !== 'snoozed' &&
      taskKey.startsWith(COVER_WARNING) &&
      taskKey.endsWith(`:${plantingId}`),
  );
