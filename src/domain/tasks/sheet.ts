/** The jobs of a month on one sheet of paper, for the wall of the shed: what there is to do where. */
import { addDays, monthOf, yearOf } from '../dates';
import { formatRange, MONTH_NAMES } from '../reasons/format';
import { bringWords, cropNoun, isAskingAfter, isAskingIf } from '../schedule';
import { earlier, later } from '../schedule/anchors';
import type { CustomTask, DateWindow, ISODate, Plot, Task, TaskState } from '../types';
import { CLOSING_DAYS } from './agenda';
import { nextTurn } from './custom';
import { isSettledByWarning, latestDecisions } from './decisions';
import { foretoldTasks, WAITING } from './foretold';
import { type PlotOutlook, type PlotRecords, placePlantings } from './gather';
import { monthJobs } from './month';
import { nameList, type PlotNames, treeWords } from './names';
import type { PlotContents } from './plot-contents';
import { settingOut, settingOutWords, type TapeUnit } from './setting-out';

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
  /** How deep and where it goes, and what to cover it with, for what is sown or planted. */
  how: string[];
}

export interface SheetPlace {
  /** Two beds can have one name. */
  key: string;
  /** 'Bed 2', 'Trees and bushes', 'Indoors', or 'Around the plot' for what is tied to none. */
  place: string;
  jobs: SheetJob[];
}

const TREES = 'Trees and bushes';
const INDOORS = 'Indoors';
const ELSEWHERE = 'Around the plot';

type SheetRecords = PlotContents &
  Pick<PlotRecords, 'customTasks'> & { plot: Pick<Plot, 'northBearingDeg'> };

/** One job, or several that read as one, down to the days. */
interface Line extends Dated {
  tasks: [Task, ...Task[]];
  when: string;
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
  unit: TapeUnit = 'cm',
): SheetPlace[] {
  const { today } = outlook;
  const from = later(today, month.first);
  const turns = customTasks.flatMap((job) => turnsUntil(month.last, job, today));
  const all = { ...records, customTasks: turns };
  const open = stillToDo(foretoldTasks(all, outlook), records.taskStates).filter((dated) =>
    isIn(dated, today, month),
  );

  /** By the bed itself, because two of them can have one name. */
  const lines = new Map<string, { place: string; here: Map<string, Line> }>();
  for (const dated of open) {
    const { task } = dated;
    const place = placeOf(task, names);
    const id = place === names.bed(task.bedId ?? '') ? (task.bedId ?? place) : place;
    const { here } = lines.get(id) ?? { here: new Map<string, Line>() };
    lines.set(id, { place, here });
    const when = whenWords(dated, from, month);
    // Only with the same days: the second round of a crop is a job of its own, and nobody would
    // hear of it again. A job of the user's own is never the same as another.
    const what = task.treeId ? task.title : `${task.kind} ${titleOf([task], names)}`;
    const alike = task.kind === 'custom' ? task.key : `${what}, ${when}`;
    const line = here.get(alike);
    if (line) line.tasks.push(task);
    else here.set(alike, { ...dated, tasks: [task], when });
  }

  const placed = placePlantings(all, outlook);
  const howOf = (task: Task): string[] => {
    const how = settingOut(task, placed, records.beds, records.plot.northBearingDeg);
    const words = [how && settingOutWords(how, unit), bringWords(task)].filter(Boolean).join(' ');
    return words ? [words] : [];
  };
  const places = [...lines].map(([key, { place, here }]) => ({
    key,
    place,
    jobs: [...here.values()].sort(byDays).map(({ tasks, when }) => ({
      key: tasks[0].key,
      title: titleOf(tasks, names),
      when,
      how: [...new Set(tasks.flatMap(howOf))],
    })),
  }));

  const upkeep = monthJobs(records, { ...outlook, today: from }).shown.map(({ key, title }) => ({
    key,
    title,
    when: '',
    how: [],
  }));
  const around = places.find(({ place }) => place === ELSEWHERE);
  if (around) around.jobs.push(...upkeep);
  else if (upkeep.length > 0) places.push({ key: ELSEWHERE, place: ELSEWHERE, jobs: upkeep });
  return places.sort((a, b) => rank(a) - rank(b) || inOrder.compare(a.place, b.place));
}

const byDays = ({ days: a }: Line, { days: b }: Line) =>
  a.to.localeCompare(b.to) || a.from.localeCompare(b.from);

/** Bed 2 comes before Bed 10. */
const inOrder = new Intl.Collator('en-GB', { numeric: true });
const rank = ({ place }: SheetPlace): number => [TREES, INDOORS, ELSEWHERE].indexOf(place);

/**
 * Each turn of a job that comes round again, to the end of a month: on paper the next one does not
 * come up once the last is ticked. Of those that have gone by, only the one that is due.
 */
function turnsUntil(last: ISODate, job: CustomTask, today: ISODate): CustomTask[] {
  const { repeat } = job;
  const turns = [job];
  if (!repeat || !job.due) return turns;
  for (let turn = job; ; ) {
    const { due = today } = turn;
    turn = { ...job, ...nextTurn({ ...turn, repeat }, later(due, addDays(today, -1))) };
    if (!turn.due || turn.due > last) return turns;
    turns.push(turn);
  }
}

interface Dated {
  task: Task;
  /** From the day on which the user wants to hear of it, if they put it off. */
  days: DateWindow;
  /** After the last of the days it is too late for this year. */
  isLastChance: boolean;
}

/** Without what is done or turned down, and without questions, which paper can't take an answer to. */
function stillToDo(tasks: readonly Task[], states: readonly TaskState[]): Dated[] {
  const decided = latestDecisions(states);
  return tasks.flatMap((task): Dated[] => {
    const key = task.key.endsWith(WAITING) ? task.key.slice(0, -WAITING.length) : task.key;
    const said = [decided.get(key), decided.get(`${key}${WAITING}`)];
    if (said.some((one) => one?.state === 'done' || one?.state === 'dismissed')) return [];
    if (isSettledByWarning(task, decided)) return [];
    if (isAskingAfter(task) || isAskingIf(task) || task.kind === 'observe') return [];
    const until = said.reduce((day, one) => later(day, one?.until ?? ''), '');
    const from = later(until, task.window.from);
    const to = later(until, task.window.to);
    const { lastChance } = task;
    if (!lastChance || lastChance > to) return [{ task, days: { from, to }, isLastChance: false }];
    const days = { from: earlier(from, lastChance), to: lastChance };
    return [{ task, days, isLastChance: true }];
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
function whenWords(
  { task: { lastChance }, days: { from, to }, isLastChance }: Dated,
  start: ISODate,
  { last }: SheetMonth,
): string {
  const day = (date: ISODate) => formatRange({ from: date, to: date });
  if (to < start) {
    if (isLastChance) return `the last good day was ${day(to)}`;
    if (lastChance && lastChance < start) return `the last good day was ${day(lastChance)}`;
    // As on Today, which says until when it is still worth doing once that is near.
    return lastChance && lastChance <= later(last, addDays(start, CLOSING_DAYS))
      ? `late, last chance by ${day(lastChance)}`
      : `late, due by ${day(to)}`;
  }
  if (to > last) return from > start ? `from ${day(from)}` : '';
  const words = from > start ? formatRange({ from, to }) : `by ${day(to)}`;
  return isLastChance ? `${words}, last chance` : words;
}
