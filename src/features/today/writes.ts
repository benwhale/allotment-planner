/** Everything that Today saves. Each call is one step that can be undone, and returns its id. */
import { db, type Repo, repo, type Tx } from '@/db';
import { editWindow, isPerennial, logStage, type ScheduleContext } from '@/domain/schedule';
import { customDone, customIdOf, firstDueOf, nextTurn, type When } from '@/domain/tasks';
import type {
  Amendment,
  Crop,
  CustomTask,
  FrostSeen,
  ISODate,
  New,
  Task,
  TaskState,
} from '@/domain/types';
import { failIn, leaveOutIn } from '@/services/ending';
import type { Records } from './records';

type Saved = Promise<number | null>;
type On = { repo: Repo };
/** What has been decided about jobs so far. */
type Decided = Pick<Records, 'taskStates'>;
type Known = Decided & Pick<Records, 'library'>;
type Keyed = Pick<Task, 'key'>;

/** What some soil jobs have to be asked before they can be written down. */
export type Answers = Pick<Amendment, 'mulch' | 'ph'>;

export function questionOf({ action }: Task): keyof Answers | null {
  if (!action || !('amendment' in action)) return null;
  if (action.amendment === 'mulch') return 'mulch';
  return action.amendment === 'ph-test' ? 'ph' : null;
}

/** The mulch that was used last. */
export function usualAnswers(
  amendments: readonly { date: string; mulch?: Answers['mulch'] }[],
): Answers {
  const last = amendments
    .filter((a) => a.mulch !== undefined)
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
  return { mulch: last?.mulch ?? 'compost', ph: 6.5 };
}

/**
 * Writes down that jobs were done, all as one step: a stage in the life of a planting, something
 * done to a bed, the user's own job, or else only that it needs no more thought.
 */
export async function finish(
  label: string,
  tasks: readonly Task[],
  day: ISODate | When,
  known: Known,
  answers: Answers = {},
  on: On = { repo },
): Saved {
  const when = typeof day === 'string' ? { date: day, isRough: false } : day;
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    for (const task of tasks) await finishOne(tx, task, when, known, answers);
  });
  return historyId;
}

/** Whether a crop may have come to nothing. One that was picked did not, nor does green manure. */
export function canComeToNothing(
  crop: Crop,
  plantingId: string | undefined,
  { plantings, harvests }: Pick<Records, 'plantings' | 'harvests'>,
): boolean {
  if (isPerennial(crop) || harvests.some((h) => h.plantingId === plantingId)) return false;
  return plantings.some(
    ({ id, actual, plan }) =>
      id === plantingId && !actual.firstHarvest && (!plan.clear || Boolean(plan.firstHarvest)),
  );
}

/** Whether a job is to start a crop, so that without it nothing comes of the plan. */
export const startsCrop = ({ action, plantingId }: Pick<Task, 'action' | 'plantingId'>): boolean =>
  plantingId !== undefined &&
  action !== undefined &&
  'stage' in action &&
  ['sowIndoors', 'sowDirect', 'plantOut'].includes(action.stage);

/** Whether a job puts a crop in its bed. What is sown to be moved later has a seedbed first. */
export function isIntoGround(
  { action, plantingId }: Pick<Task, 'action' | 'plantingId'>,
  { plantings }: Pick<Records, 'plantings'>,
): boolean {
  if (!action || !('stage' in action)) return false;
  if (action.stage === 'plantOut') return true;
  const planting = plantings.find(({ id }) => id === plantingId);
  return action.stage === 'sowDirect' && !planting?.plan.plantOut;
}

/** Whether nothing is to be said of a job yet, because somebody put it off. */
export const isPutOff = (key: string, taskStates: Decided['taskStates'], today: ISODate): boolean =>
  taskStates.some(
    ({ taskKey, state, until }) =>
      taskKey === key && state === 'snoozed' && until !== undefined && until > today,
  );

/** Leaves out crops this year that nobody started, or gives up plants that never went into a bed. */
export async function leaveOut(
  label: string,
  tasks: readonly Task[],
  known: Pick<Known, 'library'>,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    for (const task of tasks) await leaveOutOne(tx, task, known);
  });
  return historyId;
}

async function leaveOutOne(
  tx: Tx,
  { plantingId }: Pick<Task, 'plantingId'>,
  { library }: Pick<Known, 'library'>,
): Promise<void> {
  const row = plantingId && (await tx.get('plantings', plantingId));
  const crop = row && library.crop(row.cropId);
  if (!crop) return;
  // Also what is in pots: it held no ground, and nobody has said when it went or why.
  await leaveOutIn(tx, row.id);
}

/** A crop that is not over yet, whatever its season says: it lasts until then, and is asked after. */
export async function keepUntil(
  label: string,
  { plantingId }: Pick<Task, 'plantingId'>,
  until: ISODate,
  ctx: ScheduleContext,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    const row = plantingId && (await tx.get('plantings', plantingId));
    if (!row) return;
    const dates = editWindow(row, 'lastHarvest', { from: until, to: until }, ctx);
    await tx.update('plantings', row.id, dates);
  });
  return historyId;
}

export interface CaughtUp {
  done: readonly (readonly [Task, When])[];
  /** Crops that came to nothing. Why is asked on their page. */
  failed?: readonly (readonly [Task, When])[];
  letGo: readonly Task[];
}

/**
 * Goes through what was left lying: some was done on a day of its own, and some is let go. What
 * comes round again does so after today.
 */
export async function catchUp(
  label: string,
  { done, failed = [], letGo }: CaughtUp,
  today: ISODate,
  known: Known,
  answers: Answers,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    for (const [task, when] of done) await finishOne(tx, task, when, known, answers, today);
    for (const [{ plantingId: id = '' }, when] of failed) {
      const row = await tx.get('plantings', id);
      const crop = row && known.library.crop(row.cropId);
      if (crop) await failIn(tx, { id, crop }, when);
    }
    for (const task of letGo) {
      if (startsCrop(task)) {
        await leaveOutOne(tx, task, known);
        continue;
      }
      const customId = customIdOf(task);
      const own = customId ? await tx.get('customTasks', customId) : undefined;
      if (own?.repeat) {
        await tx.update('customTasks', own.id, nextTurn({ ...own, repeat: own.repeat }, today));
      } else {
        await dropOne(tx, task, known);
      }
    }
  });
  return historyId;
}

async function finishOne(
  tx: Tx,
  task: Task,
  { date, isRough }: When,
  known: Known,
  answers: Answers,
  today: ISODate = date,
): Promise<void> {
  const { action, plantingId, bedId } = task;
  const about = isRough ? { about: true } : {};
  const customId = customIdOf(task);
  if (customId) {
    const row = await tx.get('customTasks', customId);
    if (row) await tx.update('customTasks', row.id, customDone(row, date, today));
  } else if (action && 'stage' in action && plantingId) {
    const row = await tx.get('plantings', plantingId);
    const crop = row && known.library.crop(row.cropId);
    if (crop)
      await tx.update('plantings', row.id, logStage(row, action.stage, date, crop, { isRough }));
  } else if (action && 'amendment' in action && bedId) {
    const question = questionOf(task);
    const answer = question ? { [question]: answers[question] } : {};
    await tx.add('amendments', { bedId, date, ...about, kind: action.amendment, ...answer });
  } else {
    if (action && 'cover' in action && bedId) {
      await tx.add('amendments', { bedId, date, ...about, kind: 'covered', cover: action.cover });
    }
    await decide(tx, known, task.key, { state: 'done', doneAt: date });
  }
}

type Decision = Pick<TaskState, 'state' | 'until' | 'doneAt'>;

/** There is one record for each job, with the latest word on it. */
async function decide(
  tx: Tx,
  { taskStates }: Decided,
  taskKey: string,
  { state, until, doneAt }: Decision,
): Promise<void> {
  const known = taskStates.find((row) => row.taskKey === taskKey);
  const row = known && (await tx.get('taskStates', known.id));
  if (row) await tx.update('taskStates', row.id, { state, until, doneAt });
  else await tx.add('taskStates', { taskKey, state, until, doneAt });
}

/** Says nothing more of jobs until a day. */
export async function putOff(
  label: string,
  tasks: readonly Keyed[],
  until: ISODate,
  known: Decided,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    for (const { key } of tasks) await decide(tx, known, key, { state: 'snoozed', until });
  });
  return historyId;
}

/** Says nothing more of jobs at all. One that the user wrote down is deleted. */
export async function drop(
  label: string,
  tasks: readonly Keyed[],
  known: Decided,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    for (const task of tasks) await dropOne(tx, task, known);
  });
  return historyId;
}

async function dropOne(tx: Tx, task: Keyed, known: Decided): Promise<void> {
  const customId = customIdOf(task);
  if (!customId) await decide(tx, known, task.key, { state: 'dismissed' });
  else if (await tx.get('customTasks', customId)) await tx.remove('customTasks', customId);
}

/** Marks a warning as dealt with, which can take several keys, or a general job as done. */
export async function settle(
  label: string,
  keys: string | readonly string[],
  date: ISODate,
  known: Decided,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    for (const key of [keys].flat()) await decide(tx, known, key, { state: 'done', doneAt: date });
  });
  return historyId;
}

/** Forgets what was decided about a job, so that it comes up again. */
export async function bringBack(
  label: string,
  key: string,
  known: Decided,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, (tx) => forget(tx, [key], known));
  return historyId;
}

async function forget(tx: Tx, keys: readonly string[], { taskStates }: Decided): Promise<void> {
  for (const { id, taskKey } of taskStates) {
    if (keys.includes(taskKey) && (await tx.get('taskStates', id))) {
      await tx.remove('taskStates', id);
    }
  }
}

/** Forgets that a frost was dealt with, once it is gone. The user did nothing, so it is no step. */
export async function forgetFrost(
  keys: readonly string[],
  known: Decided,
  on: On = { repo },
): Promise<void> {
  await on.repo.transaction('Frost gone', (tx) => forget(tx, keys, known), { undoable: false });
}

type CustomFields = Pick<New<CustomTask>, 'title' | 'due' | 'repeat' | 'bedId'>;

/** Adds a job of the user's own, or changes one. */
export async function saveCustomJob(
  label: string,
  fields: CustomFields,
  id: string | undefined,
  on: On = { repo },
): Saved {
  const { title, due, repeat, bedId } = fields;
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    const before = id ? await tx.get('customTasks', id) : undefined;
    const job = { title, due, repeat, bedId, firstDue: firstDueOf(fields, before) };
    if (id) await tx.update('customTasks', id, job);
    else await tx.add('customTasks', job);
  });
  return historyId;
}

/**
 * Remembers the frosts that Today has shown, unless something else is remembered by now than what
 * they were compared with. Today compares them again then, or a change would never be told.
 */
export async function rememberFrost(
  news: FrostSeen,
  comparedWith: FrostSeen | null,
  on = { db, repo },
): Promise<void> {
  await on.db.transaction('rw', on.db.settings, async () => {
    const seen = await on.repo.getSetting('frostSeen');
    if (JSON.stringify(seen) !== JSON.stringify(comparedWith)) return;
    await on.repo.setSetting('frostSeen', news);
  });
}
