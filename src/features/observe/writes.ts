/** Everything this feature saves. Each call is one step that can be undone, and returns its id. */
import { type RecordPatch, type Repo, repo, type Tx } from '@/db';
import type { Acceptance } from '@/domain/forecast';
import { logStage } from '@/domain/schedule';
import type { Crop, ISODate, Observation, TaskState } from '@/domain/types';

export type Saved = Promise<number | null>;
type On = { repo: Repo };

/** One planting or one tree. */
export type Owner = { plantingId: string } | { treeId: string };

export type Sight = Pick<
  Observation,
  'milestone' | 'notYet' | 'extent' | 'readiness' | 'heightCm' | 'vigour' | 'notes'
>;

const isOf = (owner: Owner) => (o: Observation) =>
  'plantingId' in owner ? o.plantingId === owner.plantingId : o.treeId === owner.treeId;

/** Writes down what was seen on a day. */
export async function observe(
  label: string,
  owner: Owner,
  sight: Partial<Sight>,
  date: ISODate,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, (tx) =>
    tx.add('observations', { ...owner, ...sight, date }),
  );
  return historyId;
}

/** Says anew when a milestone was seen this season, or with null that it was not. */
export async function resight(
  label: string,
  owner: Owner,
  known: readonly Observation[],
  { milestone, extent }: Pick<Observation, 'extent'> & Required<Pick<Observation, 'milestone'>>,
  date: ISODate | null,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    const before = known.filter((o) => isOf(owner)(o) && o.milestone === milestone && !o.notYet);
    for (const { id } of before) {
      if (await tx.get('observations', id)) await tx.remove('observations', id);
    }
    // What else was noted with it, such as a height, was said of that day and not of another.
    if (date) await tx.add('observations', { ...owner, milestone, extent, date });
  });
  return historyId;
}

type States = readonly TaskState[];

async function decide(
  tx: Tx,
  states: States,
  taskKey: string,
  decision: Pick<TaskState, 'state' | 'doneAt' | 'until'>,
): Promise<void> {
  const known = states.find((row) => row.taskKey === taskKey);
  const row = known && (await tx.get('taskStates', known.id));
  if (row) await tx.update('taskStates', row.id, { until: undefined, ...decision });
  else await tx.add('taskStates', { taskKey, ...decision });
}

/** Not now: it rests until a day. It counts as asked today, so that no other takes its place. */
export async function skip(
  label: string,
  taskKey: string,
  { today, until }: { today: ISODate; until: ISODate },
  states: States,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, (tx) =>
    decide(tx, states, taskKey, { state: 'snoozed', until, doneAt: today }),
  );
  return historyId;
}

/** A crop that was picked over and over has given its last. */
export async function finish(
  label: string,
  plantingId: string,
  crop: Crop,
  date: ISODate,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    const row = await tx.get('plantings', plantingId);
    if (row) await tx.update('plantings', row.id, logStage(row, 'lastHarvest', date, crop));
  });
  return historyId;
}

/** Carries out a change to the plan. The proposal is decided with it, and so are its alternatives. */
export async function accept(
  label: string,
  { changed, removed, added, isSeries, jobs }: Acceptance,
  decided: { key: string; today: ISODate; states: States },
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    for (const { id, fields } of changed) {
      if (await tx.get('plantings', id)) {
        await tx.update('plantings', id, fields as RecordPatch<'plantings'>);
      }
    }
    for (const id of removed) {
      if (await tx.get('plantings', id)) await tx.remove('plantings', id);
    }
    let group: string | undefined;
    for (const [successionIndex, { guests = [], ...row }] of added.entries()) {
      const seed = Math.floor(Math.random() * 2 ** 31);
      const linked = group ? { successionGroupId: group, successionIndex } : {};
      const { id: hostId } = await tx.add('plantings', { ...row, ...linked, seed });
      if (isSeries && !group) {
        // The first one lends its id to the group.
        group = hostId;
        await tx.update('plantings', hostId, { successionGroupId: group, successionIndex: 0 });
      }
      for (const id of guests) {
        if (await tx.get('plantings', id)) await tx.update('plantings', id, { hostId });
      }
    }
    for (const job of jobs) await tx.add('customTasks', job);
    await decide(tx, decided.states, decided.key, { state: 'done', doneAt: decided.today });
  });
  return historyId;
}

/** Turns a proposal down, until the crop is another week out. */
export async function dismiss(
  label: string,
  key: string,
  states: States,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, (tx) =>
    decide(tx, states, key, { state: 'dismissed' }),
  );
  return historyId;
}
