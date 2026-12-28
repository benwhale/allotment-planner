/** What the screens say about free ground and about the crops for it. */
import { daysBetween } from '@/domain/dates';
import {
  capital,
  describeReason,
  formatAbout,
  formatRange,
  listOf,
  type ReasonNames,
} from '@/domain/reasons';
import { cropsOf } from '@/domain/rotation/groups';
import { cropNoun, titleOf } from '@/domain/schedule';
import {
  type BedSuggestion,
  dateWords,
  type FilledGap,
  type Gap,
  type Standing,
} from '@/domain/suggest';
import type { Crop, ISODate, Reason } from '@/domain/types';
import type { BedReasons } from '@/ui/BedReasons';

export const suggestionTitle = ({ crop, variety, item }: BedSuggestion): string =>
  titleOf(crop, variety?.name ?? item?.varietyName);

/** More of them than this is a lecture. */
const MOST_REASONS = 2;

/** Whether it is on the list and in the box, which the user knows best. */
function ownWords({ item, packet }: BedSuggestion): string[] {
  if (item) return [packet ? 'On your grow list, and in your seed box.' : 'On your grow list.'];
  return packet ? ['In your seed box.'] : [];
}

/** Why this crop. Most beds have sun enough for most crops, so that is only said for want of more. */
function whyWords(suggestion: BedSuggestion, names: ReasonNames): string[] {
  const { reasons } = suggestion;
  const others = reasons.filter(({ kind }) => kind !== 'sun');
  const words = (some: readonly Reason[]) => some.map((one) => `${describeReason(one, names)}.`);
  const why = [...ownWords(suggestion), ...words(others)];
  return (why.length > 0 ? why : words(reasons)).slice(0, MOST_REASONS);
}

/** A crop that is still to come in the same season has not grown there yet. */
const against = (reason: Reason, season: number, names: ReasonNames): string =>
  reason.kind === 'rotation' && reason.lastYear === season
    ? `${capital(cropsOf(reason.group))} have a place here in ${season} as well`
    : describeReason(reason, { ...names, year: season });

/** The same shape as the reasons for a bed, so that both read alike. */
export const suggestionWords = (
  suggestion: BedSuggestion,
  names: ReasonNames,
  today: ISODate,
): Parameters<typeof BedReasons>[0]['choice'] => ({
  roomWords: dateWords(suggestion, today),
  goodWords: whyWords(suggestion, names),
  noteWords: suggestion.notes.map((note) => `${describeReason(note, names)}.`).join(' '),
  warnings: suggestion.cons.map(({ level, title, reasons }) => ({
    id: reasons.some(({ kind }) => kind === 'rotation') ? 'rotation' : title,
    level,
    title,
    detail: reasons.map((one) => `${against(one, suggestion.season, names)}.`).join(' '),
  })),
});

/** A bed is as good as free when there is less in it than this. */
const NEARLY_ALL = 0.9;

const SHARES: readonly [share: number, words: string][] = [
  [0.12, 'A small part of it'],
  [0.25, 'About a quarter of it'],
  [0.33, 'About a third of it'],
  [0.5, 'About half of it'],
  [0.67, 'About two thirds of it'],
  [0.75, 'About three quarters of it'],
];

/** Nothing is planned for as long as anybody looks ahead. */
const FAR_DAYS = 300;

type CropOf = (id: string) => Crop | undefined;

/** 'Free from about mid Jul until leeks go in, in about early Sep.' */
export function gapWords(
  { from, until, next, share }: Gap,
  cropOf: CropOf,
  today: ISODate,
): string {
  const [, part] = SHARES.reduce((a, b) =>
    Math.abs(b[0] - share) < Math.abs(a[0] - share) ? b : a,
  );
  const day = (date: ISODate) => {
    const year = daysBetween(today, date) > FAR_DAYS ? ` ${date.slice(0, 4)}` : '';
    return `${formatAbout(date)}${year}`;
  };
  const what = share < NEARLY_ALL ? `${part} is free` : 'Free';
  const since = from <= today ? 'now' : `from about ${day(from)}`;
  if (!until || !next) return `${what} ${since}, and nothing is planned after that.`;
  const crop = cropOf(next.cropId);
  const noun = crop ? cropNoun(crop) : 'the next crop';
  const planned = next.isDrafted ? `${noun} in your draft` : noun;
  return `${what} ${since}, until the ${planned} in about ${day(until)}.`;
}

/** What an unused draft has for a bed: 'Your draft has carrots here, late Jun to early Dec.' */
export function draftWords(standing: readonly Standing[]): string | null {
  const byItem = new Map<string, Standing[]>();
  for (const one of standing) {
    const key = one.row.growItemId ?? one.plantingId;
    byItem.set(key, [...(byItem.get(key) ?? []), one]);
  }
  const crops = [...byItem.values()].map((some) => {
    const { crop, from, until } = some[0] as Standing;
    return `${cropNoun(crop)} (${formatRange({ from, to: until }, { about: true })})`;
  });
  return crops.length > 0 ? `Your draft has a place here for ${listOf(crops, 'and')}.` : null;
}

/** Something on the grow list is wanted once, and is suggested for more than one bed. */
export function isRepeated(all: readonly FilledGap[]): boolean {
  const listed = all.flatMap(({ fillers }) => fillers.flatMap(({ item }) => item?.id ?? []));
  return new Set(listed).size < listed.length;
}
