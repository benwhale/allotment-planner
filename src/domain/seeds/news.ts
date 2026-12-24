/** What Today says about the seed box: one thing at a time, and only when it helps. */
import { daysBetween, monthOf, yearOf } from '../dates';
import type { ISODate } from '../types';
import { isDismissed, type SeedBox } from './box';
import { type ReplaceLine, replaceList } from './replace';
import { type Sowable, sowableFromBox } from './sowable';

/** `key` is the `taskKey` under which the user can put it away. */
export type SeedNews =
  { kind: 'order'; key: string; lines: ReplaceLine[] } | { kind: 'sow'; key: string; row: Sowable };

/** From November to January, when most people order their seed for the year ahead. */
const orderingFor = (today: ISODate): number | null =>
  monthOf(today) >= 11 ? yearOf(today) + 1 : monthOf(today) === 1 ? yearOf(today) : null;

/** For this long after its season opens, a packet that the plan does not use is news. */
const NEWS_DAYS = 14;

export function seedNews(box: SeedBox): SeedNews | null {
  const { today } = box;
  const year = orderingFor(today);
  const orderKey = `seed:order:${year}`;
  if (year && !isDismissed(box, orderKey)) {
    const lines = replaceList(box);
    if (lines.length > 0) return { kind: 'order', key: orderKey, lines };
  }
  for (const row of sowableFromBox(box).now) {
    const { from } = row.start.window;
    const key = `seed:sow:${row.packet.id}:${yearOf(from)}`;
    const isNews = daysBetween(from, today) <= NEWS_DAYS;
    const isUsed = row.inPlan.length > 0 || row.underWay.length > 0;
    if (isNews && !isUsed && row.state !== 'replace' && !isDismissed(box, key)) {
      return { kind: 'sow', key, row };
    }
  }
  return null;
}
