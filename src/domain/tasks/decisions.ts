/** What the user has decided about jobs. */
import type { TaskState } from '../types';

/** The latest word on each job, by its key. Two devices can have saved one each. */
export function latestDecisions(states: readonly TaskState[]): Map<string, TaskState> {
  const latest = new Map<string, TaskState>();
  for (const state of states) {
    const known = latest.get(state.taskKey);
    if (!known || state.updatedAt >= known.updatedAt) latest.set(state.taskKey, state);
  }
  return latest;
}
