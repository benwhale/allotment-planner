/** Jobs that the user wrote down. */
import { addDays, monthOf, yearOf } from '../dates';
import type { CustomTask, ISODate, Task } from '../types';

type Repeat = NonNullable<CustomTask['repeat']>;

const every: Record<Repeat, string> = {
  weekly: 'Every week',
  monthly: 'Every month',
  yearly: 'Every year',
};

/** A job without a date can be done at any time. It is given a year, so that it comes last. */
export const ANY_TIME_DAYS = 365;

export function customJobs(rows: readonly CustomTask[], today: ISODate): Task[] {
  return rows
    .filter((row) => row.repeat || !row.doneAt)
    .map((row) => ({
      // Each time that a job comes round it has a key of its own.
      key: `custom:${row.id}${row.due ? `:${row.due}` : ''}`,
      kind: 'custom',
      title: row.title,
      window: row.due
        ? { from: row.due, to: row.due }
        : { from: today, to: addDays(today, ANY_TIME_DAYS) },
      ...(row.bedId && { bedId: row.bedId }),
      reasons: row.repeat ? [{ kind: 'text', text: every[row.repeat] }] : [],
    }));
}

/** The id of the record behind one of these jobs. Null for any other job. */
export const customIdOf = ({ key }: Pick<Task, 'key'>): string | null =>
  /^custom:([^:]+)/.exec(key)?.[1] ?? null;

/**
 * What to store when one is done. A job that repeats keeps to its own days: done late or early, the
 * next is the first of them after both that day and the one it was due. One that was done a while ago
 * comes next after `today`, because the turns in between have gone by.
 */
export function customDone(
  { due, firstDue, repeat }: Pick<CustomTask, 'due' | 'firstDue' | 'repeat'>,
  doneAt: ISODate,
  today: ISODate = doneAt,
): Pick<CustomTask, 'doneAt' | 'due' | 'firstDue'> {
  if (!repeat) return { doneAt };
  return { doneAt, ...nextTurn({ due, firstDue, repeat }, today) };
}

/** When a job that repeats comes round again after a day, done or not. */
export function nextTurn(
  { due, firstDue, repeat }: Pick<CustomTask, 'due' | 'firstDue'> & { repeat: Repeat },
  after: ISODate,
): Pick<CustomTask, 'due' | 'firstDue'> {
  const start = due ?? after;
  const first = firstDue ?? start;
  let next = first;
  for (let n = 1; next <= start || next <= after; n++) next = timesLater(first, repeat, n);
  return { due: next, firstDue: first };
}

/** The day that a job is counted from after an edit: the old one, unless its days have changed. */
export function firstDueOf(
  { due, repeat }: Pick<CustomTask, 'due' | 'repeat'>,
  before?: Pick<CustomTask, 'due' | 'firstDue' | 'repeat'>,
): ISODate | undefined {
  if (!repeat) return undefined;
  return before?.due === due && before?.repeat === repeat ? (before.firstDue ?? due) : due;
}

function timesLater(date: ISODate, repeat: Repeat, times: number): ISODate {
  if (repeat === 'weekly') return addDays(date, 7 * times);
  const months = yearOf(date) * 12 + monthOf(date) - 1 + times * (repeat === 'yearly' ? 12 : 1);
  const firstOf = (month: number) =>
    `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, '0')}-01`;
  // The 31st becomes the last day of a shorter month.
  const last = addDays(firstOf(months + 1), -1);
  const same = `${last.slice(0, 8)}${date.slice(8)}`;
  return same < last ? same : last;
}
