/** Where the plot has ground to spare in the year ahead, and what could fill it. */
import { addDays, onYear } from '../dates';
import { countsAs, seasonAfter } from '../rotation';
import type { Planting } from '../types';
import { plantingsOf } from './accept';
import type { BedDraft, Draft } from './draft';
import { type BedSuggestion, type SuggestInput, sitesOf, suggestFor } from './for-bed';
import { type Gap, gapsOf, YEAR_DAYS } from './free';
import { maskFor } from './parts';
import type { Standing } from './sites';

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

/** Less of a bed than this is a corner that a filler might get, and no reason for another crop. */
const LEAST_SHARE = 0.25;
/** What is free after this day is ground for a green manure, or for the next season. */
const LAST_DAY = '09-01';

/** What a draft has in a bed, as if it were planned already. */
function standingOf({ placements }: BedDraft): Standing[] {
  const saved = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 0, seed: 1 };
  return placements.flatMap((one) => {
    const { item, crop, variety, from, until, place } = one;
    const mask = maskFor(place);
    return plantingsOf(one).map((fields, i): Standing => {
      const row: Planting = { ...fields, ...saved, id: `${item.id}:${i}` };
      const { region } = row;
      const about = { plantingId: row.id, row, crop, variety, group: countsAs(crop) };
      return { ...about, from, until, mask, ...(region && { region }) };
    });
  });
}

/**
 * The ground that is still free in the season of a draft once that is used, each piece with crops
 * that are not on the list.
 */
export function spareIn(
  input: SuggestInput,
  { beds }: Pick<Draft, 'beds'>,
  season: number,
  most = 3,
): FilledGap[] {
  const drafted = new Map(beds.map((one) => [one.bed.id, standingOf(one)]));
  // Whatever is on the list has had its turn.
  const items = input.items.map((item) =>
    item.seasonYear === season ? { ...item, leftOut: season } : item,
  );
  const all = { ...input, items, drafted };
  const found = sitesOf(all, season)
    .flatMap((site) => gapsOf(site, input.today, onYear(LAST_DAY, season)))
    .filter(({ share }) => share >= LEAST_SHARE)
    .sort((a, b) => byName(a.bed.name, b.bed.name) || a.from.localeCompare(b.from));
  const lists = suggestFor(found, all, most);
  return found.flatMap((gap, at) => {
    const fillers = (lists[at] ?? []).filter((one) => one.season === season);
    if (fillers.length === 0) return [];
    return { ...gap, key: `spare:${gap.bed.id}:${gap.from}`, fillers };
  });
}

const byName = new Intl.Collator('en-GB', { numeric: true }).compare;
