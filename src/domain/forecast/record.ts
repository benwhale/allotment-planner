/** How a crop has done on this plot in the seasons before, against what the library says. */
import { addDays, daysBetween } from '../dates';
import type { Reason } from '../types';
import { type Estimate, moved, widthOf } from './estimate';

export interface OwnRecord {
  /** How many seasons it comes from. */
  seasons: number;
  /** For a crop whose days count: the time it takes here. 1.1 = a tenth longer than usual. */
  pace: number;
  /** For a crop that its season brings on: by how many days that begins later here. */
  days: number;
  /** For the same: how far from that day it can be, now that it is known this well. */
  doubtDays?: number;
  /** It comes from the other crops of the plot, because this one has no record yet. */
  general?: boolean;
}

/** Less than this is no difference. */
const WORTH_SAYING_DAYS = 2;

export function recordReason({ seasons, general }: OwnRecord, days: number): Reason[] {
  if (Math.abs(days) < WORTH_SAYING_DAYS) return [];
  return [{ kind: 'own-record', days, seasons, ...(general && { general }) }];
}

/** The start of a season as it has been here. Knowing it this well can only take doubt away. */
export function asRecorded(estimate: Estimate, { days, doubtDays }: OwnRecord): Estimate {
  const { likely, ...span } = moved(estimate, days);
  if (doubtDays === undefined || widthOf(span) <= 2 * doubtDays) return { likely, ...span };
  const side = (to: number) => Math.min(Math.abs(to), doubtDays);
  return {
    from: addDays(likely, -side(daysBetween(span.from, likely))),
    likely,
    to: addDays(likely, side(daysBetween(likely, span.to))),
  };
}
