/** The jobs of a month on one sheet of paper, for the wall of the shed: what there is to do where. */
import { addDays, monthOf, yearOf } from '../dates';
import { formatRange, MONTH_NAMES } from '../reasons/format';
import { cropNoun, isAskingAfter, isAskingIf } from '../schedule';
import { earlier, later } from '../schedule/anchors';
import type { CustomTask, DateWindow, ISODate, Task, TaskState } from '../types';
import { nextTurn } from './custom';
import { isSettledByWarning, latestDecisions } from './decisions';
import { type PlotOutlook, type PlotRecords, plotTasks } from './gather';
import { monthJobs } from './month';
import { nameList, type PlotNames, treeWords } from './names';
import type { PlotContents } from './plot-contents';

/** With fewer days left than this, the next month is the one to print. */
const NEARLY_OVER_DAYS = 7;
/** This month and those after it. Further ahead too much of it would be guessed. */
const MONTHS_AHEAD = 3;

export interface SheetMonth {
  /** Its first day. */
  first: ISODate;
  last: ISODate;
  /** 'January' */
  name: string;
  year: number;
}

/** The month so many months after the one of a day. */
function monthAfter(day: ISODate, count: number): SheetMonth {
  const months = yearOf(day) * 12 + monthOf(day) - 1 + count;
  const firstOf = (n: number): ISODate =>
    `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}-01`;
  return {
    first: firstOf(months),
    last: addDays(firstOf(months + 1), -1),
    name: MONTH_NAMES[months % 12] ?? '',
    year: Math.floor(months / 12),
  };
}

/** The months that a sheet can be made for, and the one that somebody most likely wants. */
export function sheetMonths(today: ISODate): { months: SheetMonth[]; likely: SheetMonth } {
  const months = Array.from({ length: MONTHS_AHEAD }, (_, n) => monthAfter(today, n));
  const [now, next] = [monthAfter(today, 0), monthAfter(today, 1)];
  return { months, likely: addDays(today, NEARLY_OVER_DAYS) > now.last ? next : now };
}

/** One line on the sheet, with a box to tick. */
export interface SheetJob {
  key: string;
  /** 'Sow broad beans', and 'Thin the seedlings: carrots' where the title doesn't say of what. */
  title: string;
  /** '12 to 26 Jan', 'by 26 Jan', 'from 12 Jan', or nothing when any day of the month will do. */
  when: string;
}

export interface SheetPlace {
  /** 'Bed 2', 'Trees and bushes', 'Indoors', or 'Around the plot' for what is tied to none. */
  place: string;
  jobs: SheetJob[];
}

const TREES = 'Trees and bushes';
const INDOORS = 'Indoors';
const ELSEWHERE = 'Around the plot';

type SheetRecords = PlotContents & Pick<PlotRecords, 'customTasks'>;

/** One job, or several that read as one. */
interface Line {
  tasks: [Task, ...Task[]];
  days: DateWindow;
}

/**
 * What there is to do in a month, place by place: the beds in the order of their numbers, and then
 * the rest. In the month that has begun, that is what is left of it, and what is late.
 *
 * Paper cannot follow the forecast, so nothing on it waits for the weather or for a night of frost.
 */
export function jobSheet(
  { customTasks, ...records }: SheetRecords,
  { weather: _, hour: __, ...outlook }: PlotOutlook,
  month: SheetMonth,
  names: PlotNames,
): SheetPlace[] {
  const { today } = outlook;
  const from = later(today, month.first);
  const turns = customTasks.map((job) => turnIn(job, month, today));
  const tasks = plotTasks({ ...records, customTasks: turns }, outlook);
  const open = stillToDo(tasks, records.taskStates).filter((dated) => isIn(dated, today, month));

  const lines = new Map<string, Map<string, Line>>();
  for (const { task, days } of open) {
    const place = placeOf(task, names);
    const here = lines.get(place) ?? new Map<string, Line>();
    lines.set(place, here);
    const kind = `${task.kind} ${titleOf([task], names)}`;
    // A job of the user's own is never the same as another.
    const alike = task.kind === 'custom' ? task.key : task.treeId ? task.title : kind;
    const line = here.get(alike);
    if (!line) here.set(alike, { tasks: [task], days });
    else {
      line.tasks.push(task);
      line.days = {
        from: earlier(line.days.from, days.from),
        to: earlier(line.days.to, days.to),
      };
    }
  }

  const places = [...lines].map(([place, here]) => ({
    place,
    jobs: [...here.values()]
      .sort((a, b) => a.days.to.localeCompare(b.days.to) || byStart(a, b))
      .map((line) => ({
        key: line.tasks[0].key,
        title: titleOf(line.tasks, names),
        when: whenWords(line.days, from, month),
      })),
  }));

  const upkeep = monthJobs(records, { ...outlook, today: from }).shown.map(({ key, title }) => ({
    key,
    title,
    when: '',
  }));
  const around = places.find(({ place }) => place === ELSEWHERE);
  if (around) around.jobs.push(...upkeep);
  else if (upkeep.length > 0) places.push({ place: ELSEWHERE, jobs: upkeep });
  return places.sort((a, b) => rank(a) - rank(b) || inOrder.compare(a.place, b.place));
}

const byStart = (a: Line, b: Line) => a.days.from.localeCompare(b.days.from);

/** Bed 2 comes before Bed 10. */
const inOrder = new Intl.Collator('en-GB', { numeric: true });
const rank = ({ place }: SheetPlace): number => [TREES, INDOORS, ELSEWHERE].indexOf(place);

/** A job that comes round again, on its first turn in a month that is still to come. */
function turnIn(job: CustomTask, { first }: SheetMonth, today: ISODate): CustomTask {
  const { repeat, due } = job;
  if (!repeat || !due || first <= today || due >= first) return job;
  return { ...job, ...nextTurn({ ...job, repeat }, addDays(first, -1)) };
}

interface Dated {
  task: Task;
  /** From the day on which the user wants to hear of it, if they put it off. */
  days: DateWindow;
}

/** Without what is done or turned down, and without questions, which paper can't take an answer to. */
function stillToDo(tasks: readonly Task[], states: readonly TaskState[]): Dated[] {
  const decided = latestDecisions(states);
  return tasks.flatMap((task) => {
    const { state, until = '' } = decided.get(task.key) ?? {};
    if (state === 'done' || state === 'dismissed' || isSettledByWarning(task, decided)) return [];
    if (isAskingAfter(task) || isAskingIf(task) || task.kind === 'observe') return [];
    const { from, to } = task.window;
    return [{ task, days: { from: later(until, from), to: later(until, to) } }];
  });
}

function isIn({ task, days }: Dated, today: ISODate, { first, last }: SheetMonth): boolean {
  if (days.from > last) return false;
  if (days.to >= later(today, first)) return true;
  // What is late is still to be done. By a month to come it will have been, or it is past doing.
  if (today < first) return false;
  // What is past its season has been eaten, unless it is the last of a crop to be lifted.
  const stage = task.action && 'stage' in task.action && task.action.stage;
  return task.kind !== 'harvest' || stage === 'lastHarvest';
}

function placeOf(task: Task, names: PlotNames): string {
  // What is sown on a windowsill is not in its bed yet.
  if (task.kind === 'sow-indoors') return INDOORS;
  if (task.treeId) return TREES;
  return (task.bedId && names.bed(task.bedId)) || ELSEWHERE;
}

/** The title of a job, with its crop or its trees where that leaves them out. */
function titleOf(tasks: readonly [Task, ...Task[]], names: PlotNames): string {
  const [task] = tasks;
  if (task.kind === 'custom' || task.kind === 'condition') return task.title;
  const said = task.title.toLowerCase();
  if (task.treeId) {
    const ids = [...new Set(tasks.flatMap(({ treeId }) => treeId ?? []))];
    const one = ids.length === 1 && treeWords(ids[0] ?? '', names);
    return `${task.title}: ${one || nameList(ids.flatMap((id) => names.tree(id) ?? []))}`;
  }
  const crop = names.crop(task);
  if (!crop || [cropNoun(crop), crop.name].some((name) => said.includes(name.toLowerCase())))
    return task.title;
  return `${task.title}: ${cropNoun(crop)}`;
}

/** The days as they are on a calendar, because 'tomorrow' means nothing on a wall. */
function whenWords({ from, to }: DateWindow, start: ISODate, { last }: SheetMonth): string {
  const day = (date: ISODate) => formatRange({ from: date, to: date });
  if (to < start) return `late, due by ${day(to)}`;
  if (from > start) return to <= last ? formatRange({ from, to }) : `from ${day(from)}`;
  return to <= last ? `by ${day(to)}` : '';
}
