import type { KeptFor } from '@/domain/grow-list/beds';
import { type CropLookup, nounList, rotationGroups } from '@/domain/rotation';
import type { Bed } from '@/domain/types';
import type { BedLine, FamilyLine, Mark } from './model';

const inWords = new Intl.ListFormat('en-GB');
const names = (beds: readonly Pick<Bed, 'name'>[]) => inWords.format(beds.map((b) => b.name));

/** What a family had in a bed: 'Potato family, potatoes and tomatoes' */
const markWords = ({ group, crops, isMain, isTooSoon }: Mark, lookup: CropLookup): string => {
  const grown = nounList(
    crops.map(({ cropId }) => (cropId && lookup(cropId)) || { name: 'Green manure' }),
  );
  const { name } = rotationGroups[group];
  return [
    grown === name.toLowerCase() ? name : `${name}, ${grown}`,
    ...(isMain ? [] : ['a small patch']),
    ...(isTooSoon ? ['sooner than is best'] : []),
  ].join(', ');
};

/** The row of a bed for a screen reader. */
export const lineWords = ({ seasons }: BedLine, lookup: CropLookup, season: number): string =>
  seasons
    .map(({ year, marks }) => {
      const nothing = year < season ? 'nothing written down' : 'nothing planned';
      return `${year}: ${marks.map((m) => markWords(m, lookup)).join('; ') || nothing}.`;
    })
    .join(' ');

/** Where a family could go, a sentence each. */
export function familyWords(
  { group, here, good, isRest, patch, wait, keepOut }: FamilyLine,
  season: number,
): string[] {
  const { crops } = rotationGroups[group];
  const backIn = [...new Set(wait.map((one) => one.backIn))].map(
    (year) => `${names(wait.flatMap((w) => (w.backIn === year ? w.bed : [])))} until ${year}`,
  );
  const isAny = here.length + patch.length + wait.length + keepOut.length === 0;
  const rest = isAny ? 'Good in any bed.' : 'Good in all the other beds.';
  // More names than that are harder to read than those that are left.
  const isShort = isRest && good.length > (isAny ? 1 : 4);
  return [
    ...(here.length > 0 ? [`In ${season}: ${names(here)}.`] : []),
    ...(good.length > 0 && !isShort ? [`Good places: ${names(good)}.`] : []),
    ...(patch.length > 0 ? [`Fine too, after only a small patch: ${names(patch)}.`] : []),
    ...(backIn.length > 0 ? [`Better left for now: ${backIn.join(', ')}.`] : []),
    ...(keepOut.length > 0
      ? [`Keep ${crops} out of ${names(keepOut.map((k) => k.bed))}: a disease was found there.`]
      : []),
    ...(isShort ? [rest] : []),
  ];
}

const reasons: Record<Exclude<KeptFor, 'any' | 'rest'>, [string, string]> = {
  trees: ['is for its trees', 'are for their trees'],
  staying: ['is for crops that stay', 'are for crops that stay'],
  seedlings: ['is for seedlings', 'are for seedlings'],
};

/** 'Fruit bed is for its trees, so it takes no part.' */
export function apartWords(apart: readonly { bed: Pick<Bed, 'name'>; kept: KeptFor }[]): string[] {
  return (Object.keys(reasons) as (keyof typeof reasons)[]).flatMap((kind) => {
    const beds = apart.flatMap(({ bed, kept }) => (kept === kind ? bed : []));
    const [one, many] = reasons[kind];
    if (beds.length === 0) return [];
    return beds.length === 1
      ? `${names(beds)} ${one}, so it takes no part.`
      : `${names(beds)} ${many}, so they take no part.`;
  });
}
