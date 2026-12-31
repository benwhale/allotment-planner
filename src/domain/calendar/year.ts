/** The jobs of a whole year, for a calendar that is not asked again tomorrow. */
import { addDays } from '../dates';
import { type PlotOutlook, type PlotRecords, plotTasks } from '../tasks';
import type { Task } from '../types';
import { WEEKS } from './visits';

/** A yearly job or season of a tree or a perennial has the year or the day it starts in its key. */
const isYearly = ({ key }: Task): boolean => /:yearly:|:harvest:\d/.test(key);

/**
 * `plotTasks` has one turn of each yearly job. The one that is on now comes round again before the
 * year is over: whoever prunes in January prunes in December as well. The weather is left out,
 * because it says nothing about a day that is weeks away.
 */
export function yearOfTasks(records: PlotRecords, outlook: Omit<PlotOutlook, 'weather'>): Task[] {
  const tasks = plotTasks(records, outlook);
  const known = new Set(tasks.map(({ key }) => key));
  const atTheEnd = { ...outlook, today: addDays(outlook.today, 7 * WEEKS), forecasts: undefined };
  const again = plotTasks(records, atTheEnd).filter((t) => isYearly(t) && !known.has(t.key));
  return [...tasks, ...again];
}
