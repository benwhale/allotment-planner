/** The jobs of a whole year, for a calendar that is not asked again tomorrow. */
import { addDays } from '../dates';
import { foretoldTasks, type PlotOutlook, type PlotRecords } from '../tasks';
import type { Task } from '../types';
import { WEEKS } from './visits';

/** A yearly job or season of a tree or a perennial has the year or the day it starts in its key. */
const isYearly = ({ key }: Task): boolean => /:yearly:|:harvest:\d/.test(key);

/**
 * `foretoldTasks` has one turn of each yearly job. The one that is on now comes round again before
 * the year is over: whoever prunes in January prunes in December as well.
 */
export function yearOfTasks(records: PlotRecords, outlook: Omit<PlotOutlook, 'weather'>): Task[] {
  const tasks = foretoldTasks(records, outlook);
  const known = new Set(tasks.map(({ key }) => key));
  const atTheEnd = { ...outlook, today: addDays(outlook.today, 7 * WEEKS), forecasts: undefined };
  const again = foretoldTasks(records, atTheEnd).filter((t) => isYearly(t) && !known.has(t.key));
  return [...tasks, ...again];
}
