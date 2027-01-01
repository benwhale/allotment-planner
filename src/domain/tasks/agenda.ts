/** Which jobs to show today, under which heading, in which order, and how many of them at first. */
import { addDays, daysBetween } from '../dates';
import type { Scheduled } from '../schedule';
import { earlier, later } from '../schedule/anchors';
import { isAskingAfter, isAskingIf, isThinning } from '../schedule/tasks';
import type { Crop, DateWindow, ISODate, Task, TaskState } from '../types';
import { isSettledByWarning, latestDecisions } from './decisions';
import { type PlotNames, titleWith } from './names';

/** What starts within this many days is on its way. */
const SOON_DAYS = 7;
/** A handful of jobs that matter, and never the hundred of a whole month (docs/01 §3). */
const SHORT_LIST = 5;

/**
 * With so many days left it is the last chance. Somebody who goes to the plot once a week has to
 * hear of it on the visit before.
 */
export const CLOSING_DAYS = 10;

/** One row of the list. */
export interface Job {
  /** The key of the first of its tasks. */
  id: string;
  /** More than one when the same is to be done in several places. One tick does for them all. */
  tasks: readonly [Task, ...Task[]];
  /** From the day the first of them can start to the day the first of them runs out. */
  window: DateWindow;
  /** Set when time is running out: the last day on which the first of them is still worth doing. */
  lastChance?: ISODate;
}

export interface JobLists {
  /** Sowing and planting that is soon too late for the season. It goes before all else. */
  closing: Job[];
  /** Their time has passed. The least late come first, because they can still be put right. */
  overdue: Job[];
  /** To be done from now on. What runs out soonest comes first. */
  today: Job[];
  /** What has to wait, then what starts this week. */
  week: Job[];
  /** The user's own that are further ahead, because nothing else lists them. */
  later: Job[];
}

export interface Agenda extends JobLists {
  /** What is ready to pick, cut or lift. Each has a row, because each is logged on its own. */
  harvest: Task[];
  /** The first thing to come and the day it starts, for a day with nothing to do. */
  next: { task: Task; from: ISODate } | null;
}

type List = keyof JobLists | 'harvest';

/** A job with the day it can start, or on which the user wants to hear of it again. */
export interface Dated {
  task: Task;
  from: ISODate;
  to: ISODate;
}

const byStart = (a: Dated, b: Dated) => a.from.localeCompare(b.from);
const byEnd = (a: Dated, b: Dated) => a.to.localeCompare(b.to);

/** Sorts out all the jobs, leaving out the ones that the user has ticked off or turned down. */
export function agenda(
  tasks: readonly Task[],
  states: readonly TaskState[],
  today: ISODate,
  names: PlotNames,
): Agenda {
  const decided = latestDecisions(states);
  const lists: Record<List, Dated[]> = {
    closing: [],
    overdue: [],
    today: [],
    week: [],
    harvest: [],
    later: [],
  };
  for (const task of tasks) {
    const { state, until = '' } = decided.get(task.key) ?? {};
    if (state === 'done' || state === 'dismissed' || isSettledByWarning(task, decided)) continue;
    const { from, to } = task.window;
    const dated = { task, from: later(until, from), to };
    const list = listFor(dated, today);
    if (list) lists[list].push(dated);
  }
  const urgency = ({ task }: Dated) => pickingOrder(names.crop(task));
  const [next] = [...lists.week, ...lists.later]
    .filter(({ task, from }) => from > today && task.kind !== 'wait')
    .sort(byStart);
  const lastDay = ({ task, to }: Dated) => task.lastChance ?? to;
  const closing = lists.closing.sort((a, b) => lastDay(a).localeCompare(lastDay(b)));
  return {
    closing: together(closing, names).map((job) => ({
      ...job,
      lastChance: job.tasks[0].lastChance ?? job.window.to,
    })),
    overdue: together(lists.overdue.sort(byEnd).reverse(), names),
    today: together(lists.today.sort(byEnd), names),
    week: together(lists.week.sort(byStart), names),
    later: together(lists.later.filter(({ task }) => task.kind === 'custom').sort(byStart), names),
    harvest: lists.harvest
      .sort((a, b) => urgency(a) - urgency(b) || byEnd(a, b))
      .map(({ task }) => task),
    next: next ? { task: next.task, from: next.from } : null,
  };
}

function listFor({ task, from, to }: Dated, today: ISODate): List | null {
  if (from > addDays(today, SOON_DAYS)) return 'later';
  if (from > today) return 'week';
  // One that waits for the weather runs out of time as well.
  if (task.lastChance && daysBetween(today, task.lastChance) <= CLOSING_DAYS) return 'closing';
  if (task.kind === 'wait') return 'week';
  if (task.kind !== 'harvest') return to < today ? 'overdue' : 'today';
  if (to >= today) return 'harvest';
  // What is past its season has been eaten or is past eating. What is left is to clear the ground.
  // That is a job of its own, except for crops that are cleared by lifting the last of them.
  const isLast = task.action && 'stage' in task.action && task.action.stage === 'lastHarvest';
  return isLast ? 'overdue' : null;
}

/** Pickings that are missed are lost, and slow the plants down. Leeks and roots stand and wait. */
const PICKING_ORDER: readonly Crop['harvest']['style'][] = [
  'pick-over',
  'cut-and-come-again',
  'once',
  'store',
  'stand',
];

const pickingOrder = (crop: Crop | undefined): number =>
  crop ? PICKING_ORDER.indexOf(crop.harvest.style) : PICKING_ORDER.length;

/** Makes one row of the jobs that are alike, in the place of the first of them. */
export function together(dated: readonly Dated[], names: PlotNames): Job[] {
  const groups = new Map<string, [Dated, ...Dated[]]>();
  for (const one of dated) {
    const kind = likeness(one.task, names);
    const group = groups.get(kind);
    if (group) group.push(one);
    else groups.set(kind, [one]);
  }
  return [...groups.values()].map(([first, ...others]) => ({
    id: first.task.key,
    tasks: [first.task, ...others.map((other) => other.task)],
    window: {
      from: others.reduce((from, other) => earlier(from, other.from), first.from),
      to: others.reduce((to, other) => earlier(to, other.to), first.to),
    },
  }));
}

/** The same for jobs that read as one: covering two beds, or thinning the fruit of two trees. */
function likeness(task: Task, names: PlotNames): string {
  if (task.kind === 'custom' || isAskingAfter(task) || isAskingIf(task)) return task.key;
  if (task.kind === 'condition') return `${task.kind}: ${titleWith('…', task, names)}`;
  return `${task.kind} ${task.treeId ? 'trees' : names.crop(task)?.id}: ${task.title}`;
}

/** The first few jobs, and how many more there are. None of them is further ahead than this week. */
export function shortList(
  { closing, overdue, today, week, later }: JobLists,
  most = SHORT_LIST,
): JobLists & { more: number } {
  const limit = Math.max(1, most - closing.length);
  const all = overdue.length + today.length + week.length;
  // A button for one more job would take up as much room as the job.
  if (all <= limit + 1 && !isBehind({ overdue }))
    return { closing, overdue, today, week, later: [], more: later.length };
  // However much is late, what can be done today is not pushed out by it.
  const mostLate = Math.max(limit - today.length, Math.ceil(limit / 2));
  const late = firstFew(overdue, isBehind({ overdue }) ? FEW : mostLate, MOST_THINNING);
  const now = firstFew(today, limit - late.length, MOST_THINNING - late.filter(isToThin).length);
  const soon = week.slice(0, limit - late.length - now.length);
  const more = all - late.length - now.length - soon.length + later.length;
  return { closing, overdue: late, today: now, week: soon, later: [], more };
}

/** Of the thinning, no more than this many go before other jobs, so that those are seen as well. */
const MOST_THINNING = 2;
const isToThin = ({ tasks: [task] }: Job): boolean => isThinning(task);

/**
 * The first so many, in their order. Thinning is among them if there is any: a row that needs it
 * looks well, so nobody is reminded by the plants, and by the time that they show it, it is late.
 */
function firstFew(jobs: readonly Job[], count: number, mostThinning: number): Job[] {
  const thinning = jobs.filter(isToThin).slice(0, Math.max(0, mostThinning));
  const chosen = new Set(
    [...thinning, ...jobs.filter((job) => !thinning.includes(job))].slice(0, count),
  );
  return jobs.filter((job) => chosen.has(job));
}

/** With so many overdue, somebody has been away, and would rather go through them in one go. */
const MANY_OVERDUE = 5;
export const isBehind = ({ overdue }: Pick<JobLists, 'overdue'>): boolean =>
  overdue.length >= MANY_OVERDUE;
/** They are not all to be looked at one by one. */
const FEW = 3;

/**
 * The day that a job was most likely done, for one that is logged long after: halfway its time. For
 * a crop it is never before something that was logged about it. The end of one is never before a day
 * on which the user expected it still to be there.
 */
export function likelyDay(
  { window: { from, to }, action }: Pick<Task, 'window' | 'action'>,
  today: ISODate,
  planting?: Pick<Scheduled, 'actual' | 'plan' | 'pinned' | 'lastPicked'>,
): ISODate {
  const halfway = addDays(from, Math.max(0, Math.round(daysBetween(from, to) / 2)));
  const isEnd = action && 'stage' in action && /^(lastHarvest|clear)$/.test(action.stage);
  const isStaying = isEnd && planting?.pinned?.some(({ stage }) => stage === 'lastHarvest');
  const known = [
    ...Object.values(planting?.actual ?? {}),
    planting?.lastPicked,
    isStaying ? planting?.plan.lastHarvest?.from : undefined,
  ];
  return earlier(
    today,
    known.reduce<ISODate>((day, one) => (one ? later(day, one) : day), halfway),
  );
}

/** The day on which a job with a date joins those of the week. */
export const comesUpOn = (due: ISODate): ISODate => addDays(due, -SOON_DAYS);

/**
 * The days that a job can be put off to, soonest first. For one that is still to come, only those
 * after the day it starts, because the others would change nothing. None is after the last day on
 * which it is worth doing.
 */
export function laterDays(
  today: ISODate,
  { from }: { from: ISODate } = { from: today },
  lastChance?: ISODate,
): { label: string; until: ISODate }[] {
  const tomorrow = addDays(today, 1);
  // 3 January 2026 was a Saturday.
  const toSaturday = ((-daysBetween('2026-01-03', today) % 7) + 7) % 7;
  const saturday = addDays(today, toSaturday);
  const days = [
    { label: 'Tomorrow', until: tomorrow },
    ...(saturday > tomorrow ? [{ label: 'On Saturday', until: saturday }] : []),
    { label: 'In a week', until: addDays(today, 7) },
    { label: 'In two weeks', until: addDays(today, 14) },
  ];
  return days.filter(({ until }) => until > from && (!lastChance || until <= lastChance));
}
