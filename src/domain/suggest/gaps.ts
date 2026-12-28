/** Where the plot has ground to spare in the year ahead, and what could fill it. */
import { addDays, onYear } from '../dates';
import { seasonAfter } from '../rotation';
import type { Draft } from './draft';
import { draftedIn } from './drafted';
import { type BedSuggestion, type SuggestInput, sitesOf, suggestEach, suggestFor } from './for-bed';
import { type Gap, gapsOf, YEAR_DAYS } from './free';

export interface FilledGap extends Gap {
  key: string;
  /** The best first. None when nothing that the app knows would fit. */
  fillers: BedSuggestion[];
}

/**
 * Every gap of three weeks or more that begins within so many days, the soonest first, each with the
 * crops that suit it best. Those are the first of what `suggestForBed` has for it, so the same crop can
 * come up in more than one bed. Sharing them out is what a draft is for.
 */
export function gaps(
  input: SuggestInput,
  { most = 2, withinDays = YEAR_DAYS }: { most?: number; withinDays?: number } = {},
): FilledGap[] {
  const { today } = input;
  const found = sitesOf(input, seasonAfter(today))
    .flatMap((site) => gapsOf(site, today, addDays(today, withinDays)))
    .sort((a, b) => a.from.localeCompare(b.from) || byName(a.bed.name, b.bed.name));
  const fillers = suggestEach(found, input, most);
  return found.map((gap, at) => ({
    ...gap,
    key: `gap:${gap.bed.id}:${gap.from}`,
    fillers: fillers[at] ?? [],
  }));
}

/** Less of a bed than this is a corner that a filler might get, and no reason for another crop. */
const LEAST_SHARE = 0.25;
/** What is free after this day is ground for a green manure, or for the next season. */
const LAST_DAY = '09-01';

type Spare = Pick<SuggestInput, 'items' | 'records' | 'frost' | 'today'>;
const withDraft = <T extends Spare>(input: T, { beds }: Pick<Draft, 'beds'>) => ({
  ...input,
  drafted: draftedIn(beds),
});

/** The ground that is still free in the season of a draft once that is used. */
export function spareGround(input: Spare, draft: Pick<Draft, 'beds'>, season: number): Gap[] {
  return sitesOf(withDraft(input, draft), season)
    .flatMap((site) => gapsOf(site, input.today, onYear(LAST_DAY, season)))
    .filter(({ share }) => share >= LEAST_SHARE)
    .sort((a, b) => byName(a.bed.name, b.bed.name) || a.from.localeCompare(b.from));
}

/** The same with crops that are not on the list, for each piece that there are some for. */
export function spareIn(
  input: SuggestInput,
  draft: Pick<Draft, 'beds'>,
  season: number,
  most = 3,
): FilledGap[] {
  const found = spareGround(input, draft, season);
  // Whatever is on the list has had its turn.
  const items = input.items.map((item) =>
    item.seasonYear === season ? { ...item, leftOut: season } : item,
  );
  const lists = suggestFor(found, withDraft({ ...input, items }, draft), most);
  return found.flatMap((gap, at) => {
    const fillers = (lists[at] ?? []).filter((one) => one.season === season);
    if (fillers.length === 0) return [];
    return { ...gap, key: `spare:${gap.bed.id}:${gap.from}`, fillers };
  });
}

const byName = new Intl.Collator('en-GB', { numeric: true }).compare;
