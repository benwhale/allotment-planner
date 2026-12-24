import { monthOf } from '../domain/dates';
import type { ISODate, Settings } from '../domain/types';

/** Winter is for planning; from March to October the question is what needs doing today. */
export function defaultTab(pinned: Settings['pinnedTab'], today: ISODate): string {
  if (pinned !== 'auto') return `/${pinned}`;
  const month = monthOf(today);
  return month >= 3 && month <= 10 ? '/today' : '/plan';
}
