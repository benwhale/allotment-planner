/** The jobs of the coming year, shared out over one visit to the plot a week, for a calendar. */
import { addDays, daysBetween, laterOf } from '../dates';
import { capital, describeReasons, small } from '../reasons';
import { isAskingAfter, isAskingIf } from '../schedule';
import {
  ANY_TIME_DAYS,
  customIdOf,
  type Dated,
  isForFrost,
  isSettledByWarning,
  type Job,
  jobTitle,
  jobWords,
  joined,
  latestDecisions,
  midSentence,
  nextTurn,
  type PlotNames,
  placeWords,
  together,
} from '../tasks';
import type { CustomTask, ISODate, Task, TaskState } from '../types';

/** 'growing' is sowing, planting and what plants need in between. */
export type WhichJobs = 'growing' | 'all';

export interface VisitChoice {
  /** 0 is Monday. */
  weekday: number;
  /** The hour at which the calendar is to ring, 0 to 23. */
  hour: number;
  jobs: WhichJobs;
}

export interface Visit {
  date: ISODate;
  /** The Monday of its week, which stays the same when another day is chosen. */
  week: ISODate;
  jobs: readonly Job[];
}

export interface VisitInput {
  tasks: readonly Task[];
  states: readonly TaskState[];
  /** For the turns of those that repeat. `tasks` has only the next one of each. */
  customTasks: readonly CustomTask[];
  names: PlotNames;
  today: ISODate;
  /** The hour now at the plot, because a reminder for this morning is no use in the afternoon. */
  hour: number;
}

export const WEEKS = 52;
/** With so many days left or fewer it is said that this is the last chance. As on Today. */
const CLOSING_DAYS = 10;

const GROWING: readonly Task['kind'][] = [
  'sow-indoors',
  'prick-out',
  'harden-off',
  'plant-out',
  'sow-direct',
];
/** Those hang on the weather or on a look at the plants, which nobody knows weeks ahead. */
const NOT_FORESEEN: readonly Task['kind'][] = ['water', 'observe'];

// 1 January 2024 was a Monday.
const weekdayOf = (day: ISODate): number => ((daysBetween('2024-01-01', day) % 7) + 7) % 7;

/** The same day of each week for a year. The first is today if its hour is still to come. */
function visitDays({ weekday, hour }: VisitChoice, today: ISODate, hourNow: number): ISODate[] {
  const start = hourNow < hour ? today : addDays(today, 1);
  const first = addDays(start, (weekday - weekdayOf(start) + 7) % 7);
  return Array.from({ length: WEEKS }, (_, n) => addDays(first, 7 * n));
}

/**
 * Every visit of the coming year with something to do. A job is in the first one on which it can be
 * done, and once more in the last one before it is too late for the season. Weeks without jobs are
 * left out, so that nothing rings for nothing.
 */
export function visitsAhead(input: VisitInput, choice: VisitChoice): Visit[] {
  const { names, today, hour } = input;
  const days = visitDays(choice, today, hour);
  const due = new Map<ISODate, Dated[]>();
  const closing = new Map<ISODate, Dated[]>();
  const put = (on: Map<ISODate, Dated[]>, day: ISODate, one: Dated) => {
    const there = on.get(day) ?? [];
    // One that repeats is on a visit once, also when the time before was missed.
    const id = customIdOf(one.task);
    if (id === null || !there.some(({ task }) => customIdOf(task) === id)) {
      on.set(day, [...there, one]);
    }
  };
  /** The visit on which each planting starts to be hardened off. */
  const hardening = new Map<string | undefined, ISODate>();

  // No visit is in time to start those any more, so there will be nothing to thin or to pick either.
  const isTooLate = ({ lastChance }: Task) => lastChance && lastChance < (days[0] ?? today);
  const missed = new Set(
    input.tasks.filter(isTooLate).map(({ key, plantingId }) => plantingId ?? key),
  );

  for (const one of openJobs(input, choice.jobs, days.at(-1) ?? today)) {
    const { lastChance, kind, plantingId } = one.task;
    if (missed.has(plantingId ?? one.task.key)) continue;
    let day = firstVisit(one, days, today);
    if (!day) continue;
    if (kind === 'harden-off') hardening.set(plantingId, day);
    const hardened = kind === 'plant-out' && hardening.get(plantingId);
    if (hardened && day <= hardened) {
      // Plants need a week or more of it.
      const next = days.find((visit) => visit > hardened);
      if (next && (!lastChance || next <= lastChance)) day = next;
    }
    const last = lastChance && days.findLast((visit) => visit <= lastChance);
    const isLast = lastChance && day <= lastChance && daysBetween(day, lastChance) <= CLOSING_DAYS;
    put(isLast ? closing : due, day, one);
    if (last && last > day && !isLast) put(closing, last, one);
  }
  return days.flatMap((date): Visit[] => {
    const jobs = [
      ...together(closing.get(date) ?? [], names).map((job) => ({ ...job, ...lastDayOf(job) })),
      ...together(inOrder(due.get(date) ?? []), names),
    ];
    return jobs.length > 0 ? [{ date, week: addDays(date, -weekdayOf(date)), jobs }] : [];
  });
}

function lastDayOf({ tasks }: Job): Pick<Job, 'lastChance'> {
  const [day] = tasks.flatMap(({ lastChance }) => lastChance ?? []).sort();
  return day ? { lastChance: day } : {};
}

/** What is still to do, from the day that it can be done or that it was put off to. */
function openJobs(
  { tasks, states, customTasks, today }: VisitInput,
  which: WhichJobs,
  until: ISODate,
): Dated[] {
  const decided = latestDecisions(states);
  const all = [...tasks, ...furtherTurns(customTasks, today, until)];
  const isOut = ({ kind }: Task) => Number(kind === 'plant-out');
  // Planting out goes by the visit on which the hardening off starts.
  return all
    .sort((a, b) => isOut(a) - isOut(b))
    .flatMap((task): Dated[] => {
      // On Today it can be waiting for the weather, and what is decided about it then has that key.
      const [decision] = [decided.get(task.key), decided.get(`${task.key}:wait`)]
        .filter((one) => one !== undefined)
        .sort((a, b) => b.updatedAt - a.updatedAt);
      const { state, until: putOff = '' } = decision ?? {};
      if (state === 'done' || state === 'dismissed' || isSettledByWarning(task, decided)) return [];
      // Those are questions about what has been, and not jobs.
      if (isAskingAfter(task) || isAskingIf(task)) return [];
      if (NOT_FORESEEN.includes(task.kind) || isForFrost(task)) return [];
      if (which === 'growing' && !GROWING.includes(task.kind)) return [];
      const { from, to } = task.window;
      // What is past its season is not worth picking any more.
      if (task.kind === 'harvest' && to < today) return [];
      // One without a day has none on any visit.
      const isAnyTime = task.kind === 'custom' && daysBetween(from, to) >= ANY_TIME_DAYS;
      const end = isAnyTime ? addDays(until, ANY_TIME_DAYS) : to;
      return [{ task, from: laterOf(from, putOff), to: end }];
    });
}

/** The user's own jobs that repeat, each time that they come round after the next. */
function furtherTurns(rows: readonly CustomTask[], today: ISODate, until: ISODate): Task[] {
  return rows.flatMap((row) => {
    const { id, repeat, title, bedId } = row;
    if (!repeat || !row.due) return [];
    const turns: Task[] = [];
    let turn = nextTurn({ ...row, repeat }, row.due > today ? row.due : today);
    while (turn.due && turn.due <= until) {
      const window = { from: turn.due, to: turn.due };
      const key = `custom:${id}:${turn.due}`;
      turns.push({ key, kind: 'custom', title, window, ...(bedId && { bedId }), reasons: [] });
      turn = nextTurn({ ...turn, repeat }, turn.due);
    }
    return turns;
  });
}

/** The visit on or after its first day, or the one before if that would be too late for it. */
function firstVisit(
  { task, from, to }: Dated,
  days: readonly ISODate[],
  today: ISODate,
): ISODate | undefined {
  const next = days.find((day) => day >= from);
  const end = task.lastChance ?? to;
  // Beyond the last visit it is for the next file. What is late already is for the first one.
  if (!next || next <= end || end < today) return next;
  return days.findLast((day) => day < from) ?? next;
}

/** What goes into the ground first, and what can be picked last. Then what runs out soonest. */
const inOrder = (jobs: readonly Dated[]): Dated[] =>
  [...jobs].sort((a, b) => rank(a.task) - rank(b.task) || a.to.localeCompare(b.to));
const rank = ({ kind }: Task): number => (GROWING.includes(kind) ? 0 : kind === 'harvest' ? 2 : 1);

/** So many jobs are named in the title. The others are in the notes. */
const NAMED = 2;

/** 'Allotment: sow carrots, plant out the leeks and 3 more' */
export function visitTitle({ jobs }: Visit, names: PlotNames): string {
  // Which of the repeat sowings it is stands in the notes: 'sowing 2 and 3 more' is a riddle.
  const nameOf = (job: Job) =>
    `${job.lastChance ? 'last chance to ' : ''}${midSentence(jobTitle(job, names)).replace(/, sowing \d+$/, '')}`;
  const titles = [...new Set(jobs.map(nameOf))];
  // One more is as short by its name as by its number.
  const named = titles.length <= NAMED + 1 ? titles : titles.slice(0, NAMED);
  const more = jobs.filter((job) => !named.includes(nameOf(job))).length;
  return `Allotment: ${joined(more > 0 ? [...named, `${more} more`] : named)}`;
}

/** What a job needs to know besides, such as how deep. Empty when there is nothing to say. */
export type HowWords = (task: Task) => string;

/** A line for each job: 'Sow carrots. Bed 5, by Sat 20 Jun. Best done 1 to 20 Jun here.' */
export const visitLines = ({ date, jobs }: Visit, names: PlotNames, how?: HowWords): string[] =>
  jobs.map((job) => {
    const { where, when, why } = jobWords(job, date, names);
    const facts = capital([where, when].filter(Boolean).join(', '));
    // For what goes into the ground there is more to bring along, such as mesh to cover it.
    const [first] = job.tasks;
    const reasons = job.tasks.flatMap((task) => task.reasons.map((one) => describeReasons([one])));
    const all = GROWING.includes(first.kind) ? [...new Set(reasons)].join(' ') : why;
    return [`${jobTitle(job, names)}.`, facts && `${facts}.`, all, how && howAt(job, names, how)]
      .filter(Boolean)
      .join(' ');
  });

/** With the place before it where that makes a difference: 'For Bed 2, depth: 1 cm.' */
function howAt({ tasks }: Job, names: PlotNames, how: HowWords): string {
  const all = tasks.flatMap((task) => {
    const words = how(task);
    return words ? [{ words, place: placeWords(task, names) }] : [];
  });
  const isSame = new Set(all.map(({ words }) => words)).size < 2;
  return isSame
    ? (all[0]?.words ?? '')
    : all.map(({ place, words }) => `For ${place}, ${small(words)}`).join(' ');
}
