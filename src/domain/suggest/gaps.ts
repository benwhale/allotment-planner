/** Where the plot has ground to spare in the year ahead, and what could fill it. */
import { addDays } from '../dates';
import { seasonAfter } from '../rotation';
import { type BedSuggestion, type SuggestInput, sitesOf, suggestFor } from './for-bed';
import { type Gap, gapsOf, YEAR_DAYS } from './free';

export interface FilledGap extends Gap {
  key: string;
  /** The best first. None when nothing that the app knows would fit. */
  fillers: BedSuggestion[];
}

/**
 * Every gap of three weeks or more that begins within so many days, the soonest first, each with the
 * crops that suit it best.
 */
export function gaps(
  input: SuggestInput,
  { most = 2, withinDays = YEAR_DAYS }: { most?: number; withinDays?: number } = {},
): FilledGap[] {
  const { today } = input;
  const found = sitesOf(input, seasonAfter(today))
    .flatMap((site) => gapsOf(site, today, addDays(today, withinDays)))
    .sort((a, b) => a.from.localeCompare(b.from) || byName(a.bed.name, b.bed.name));
  const fillers = suggestFor(found, input, most);
  return found.map((gap, at) => ({
    ...gap,
    key: `gap:${gap.bed.id}:${gap.from}`,
    fillers: fillers[at] ?? [],
  }));
}

const byName = new Intl.Collator('en-GB', { numeric: true }).compare;
