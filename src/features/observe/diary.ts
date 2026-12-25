/** The dates of a tree, a bush or a bed of something that stays, year by year. */
import { yearOf } from '@/domain/dates';
import { cropOf, growthSteps } from '@/domain/forecast';
import { formatRange } from '@/domain/reasons/format';
import { harvestWords } from '@/domain/schedule';
import type { ISODate } from '@/domain/types';
import type { Watched } from './data';

/** Beyond this many side by side the days are too small to read. */
const MOST_YEARS = 3;

export interface Diary {
  /** The latest first. */
  years: number[];
  rows: { label: string; days: (string | null)[] }[];
}

const dayOf = (date: ISODate) => formatRange({ from: date, to: date });

/** Null while there is nothing to compare: it takes something from a year before this one. */
export function diaryOf(one: Watched, today: ISODate): Diary | null {
  const { observations, harvests } = one.signs;
  const seen = observations.filter((o) => o.milestone && !o.notYet);
  const years = [...new Set([...seen, ...harvests].map(({ date }) => yearOf(date)))]
    .sort((a, b) => b - a)
    .slice(0, MOST_YEARS);
  if (!years.some((year) => year < yearOf(today))) return null;
  const across = (dates: readonly ISODate[], which: 'first' | 'last') =>
    years.map((year) => {
      const inYear = dates.filter((date) => yearOf(date) === year).sort();
      const day = inYear.at(which === 'first' ? 0 : -1);
      return day ? dayOf(day) : null;
    });
  const picked = harvests.map(({ date }) => date);
  const { done } = harvestWords(cropOf(one));
  const rows = [
    ...growthSteps(one, today).map(({ key, label }) => ({
      label,
      days: across(
        seen.filter((o) => o.milestone === key).map(({ date }) => date),
        'first',
      ),
    })),
    { label: `First ${done}`, days: across(picked, 'first') },
    { label: `Last ${done}`, days: across(picked, 'last') },
  ];
  return { years, rows: rows.filter(({ days }) => days.some(Boolean)) };
}
