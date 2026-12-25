/** What the strip of the year and its mode say of the day that the plot is shown on. */
import { yearOf } from '@/domain/dates';
import { formatRange, monthName } from '@/domain/reasons/format';
import type { ISODate } from '@/domain/types';

const dayAndMonth = (date: ISODate) => `${Number(date.slice(8))} ${monthName(date)}`;
const inFull = (date: ISODate) => `${dayAndMonth(date)} ${yearOf(date)}`;
const inShort = (date: ISODate) => formatRange({ from: date, to: date });

/** For the title bar: 'Today, 25 December', '10 September 2027'. */
export const dayTitle = (date: ISODate, today: ISODate): string =>
  date === today ? `Today, ${dayAndMonth(date)}` : inFull(date);

/** For a title bar with little room: 'Today, 25 Dec', '10 Sep 2027'. */
export const shortDayTitle = (date: ISODate, today: ISODate): string =>
  date === today ? `Today, ${inShort(date)}` : `${inShort(date)} ${yearOf(date)}`;

/** On the flag. Before today the map shows what was logged, and after it the plan: 'Plan, 10 Sep'. */
export function dayFlag(date: ISODate, today: ISODate): string {
  const word = date === today ? 'Today' : date < today ? 'Logged' : 'Plan';
  return `${word}, ${inShort(date)}`;
}

/** The same for a screen reader: '10 September 2027, the plan'. */
export function daySpoken(date: ISODate, today: ISODate): string {
  if (date === today) return `Today, ${inFull(date)}`;
  return `${inFull(date)}, ${date < today ? 'what was logged' : 'the plan'}`;
}

export interface DayFacts {
  date: ISODate;
  today: ISODate;
  /** How many beds there are, and in how many of them nothing stands. */
  beds: number;
  empty: number;
  /** Before the first thing that was ever logged, an empty bed says nothing. */
  isBeforeRecords: boolean;
  /** 'Frost is likely.' */
  frost: string | null;
}

/** Under the title: '2 of 9 beds are empty. Frost may still come.' */
export function daySentence(facts: DayFacts): string {
  const { date, today, beds, empty, isBeforeRecords, frost } = facts;
  if (date === today) return 'Drag the flag, or tap a month.';
  if (beds === 0) return 'There are no beds yet.';
  if (date > today) return [emptyWords(empty, beds, 'is', 'are'), frost].filter(Boolean).join(' ');
  return isBeforeRecords ? 'Nothing was logged then.' : emptyWords(empty, beds, 'was', 'were');
}

function emptyWords(empty: number, beds: number, one: string, many: string): string {
  if (empty === 0) return `No bed ${one} empty.`;
  if (empty === beds) return `Every bed ${one} empty.`;
  return `${empty} of ${beds} beds ${empty === 1 ? one : many} empty.`;
}
