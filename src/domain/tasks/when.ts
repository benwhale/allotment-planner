/** Roughly when something was done, for whoever writes it down long after. */
import { addDays } from '../dates';
import { capital, formatAbout } from '../reasons/format';
import { earlier, later } from '../schedule/anchors';
import type { Scheduled } from '../schedule/reflow';
import type { ISODate, Task } from '../types';
import { likelyDay } from './agenda';

export interface When {
  date: ISODate;
  /** The date is only about right. */
  isRough: boolean;
}

/** One answer to when it was. */
export interface WhenAnswer extends When {
  id: string;
  label: string;
}

/** More of them than this are a calendar. Any other day can be typed. */
const MOST_PARTS = 7;

/**
 * The parts of the months from one day to another, each by a day in the middle of it, for which
 * `formatAbout` has the name.
 */
function partsOfMonths(from: ISODate, to: ISODate): WhenAnswer[] {
  const parts: WhenAnswer[] = [];
  for (let day = from; day <= to; ) {
    const part = Math.min(2, Math.floor((Number(day.slice(8)) - 1) / 10));
    const month = day.slice(0, 8);
    const date = earlier(to, later(from, `${month}${part}5`));
    parts.push({ id: date, label: capital(formatAbout(date)), date, isRough: true });
    day = part < 2 ? `${month}${part + 1}1` : `${addDays(`${month}28`, 4).slice(0, 8)}01`;
  }
  return parts;
}

/** When a job was done that has been due for a while: from when it could be, and for some time on. */
export function doneAnswers(
  task: Pick<Task, 'window' | 'action'>,
  today: ISODate,
  planting?: Pick<Scheduled, 'actual' | 'plan' | 'pinned' | 'lastPicked'>,
): WhenAnswer[] {
  // Nothing is done to a crop before what was done to it last.
  const known = Object.values(planting?.actual ?? {}).reduce(later, task.window.from);
  const date = likelyDay(task, today, planting);
  return [
    ...partsOfMonths(earlier(known, today), today).slice(0, MOST_PARTS),
    { id: 'forgotten', label: 'Can’t remember', date, isRough: true },
  ];
}

/** It can have been this much later than the day that is given for it so far. */
const LATER_DAYS = 30;
/** Two months in all, so that a wrong guess can be put right in one tap. */
const SPAN_DAYS = 61;

/** When something was started, around the day that is given for it so far, the earliest first. */
export function startAnswers(around: ISODate, today: ISODate): WhenAnswer[] {
  const to = earlier(addDays(around, LATER_DAYS), today);
  return partsOfMonths(addDays(to, -SPAN_DAYS), to).slice(-MOST_PARTS);
}

/** How far back most people notice that something has died. */
const LOOK_BACK_DAYS = 28;
/** More recent than this is as good as today, or a day that they know. */
const JUST_NOW_DAYS = 3;

/** When a crop failed: today, or some time in the last weeks, the latest first. */
export function failedAnswers(today: ISODate, planting?: Pick<Scheduled, 'actual'>): WhenAnswer[] {
  const from = Object.values(planting?.actual ?? {}).reduce(later, addDays(today, -LOOK_BACK_DAYS));
  return [
    { id: 'today', label: 'Today', date: today, isRough: false },
    ...partsOfMonths(earlier(from, today), today)
      .filter(({ date }) => date <= addDays(today, -JUST_NOW_DAYS))
      .reverse(),
  ];
}
