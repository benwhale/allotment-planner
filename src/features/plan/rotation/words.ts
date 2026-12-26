import type { KeptFor } from '@/domain/grow-list/beds';
import { type CropLookup, nounList, rotationGroups } from '@/domain/rotation';
import type { Bed } from '@/domain/types';
import type { BedLine, FamilyLine, Infected, Mark, PlotRotation } from './model';

const inWords = new Intl.ListFormat('en-GB');
const names = (beds: readonly Pick<Bed, 'name'>[]) => inWords.format(beds.map((b) => b.name));

/** What a family had in a bed: 'Potato family, potatoes and tomatoes' */
const markWords = (
  { group, crops, isMain, isTooSoon, isInfected }: Mark,
  lookup: CropLookup,
): string => {
  const grown = nounList(
    crops.map(({ cropId }) => (cropId && lookup(cropId)) || { name: 'Green manure' }),
  );
  const { name } = rotationGroups[group];
  return [
    grown === name.toLowerCase() ? name : `${name}, ${grown}`,
    ...(isMain ? [] : ['a small patch']),
    ...(isInfected ? ['where a disease is in the soil'] : []),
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

/** A disease in the soil, and what it means for what it catches. */
export function infectedWords(
  { bed, disease, crops, isStrict }: Infected,
  family: string,
  nameOf: (problemId: string) => string | undefined,
): string {
  const hosts = crops ? nounList(crops) : family;
  const found = `${nameOf(disease.problemId) ?? 'A disease'} was found there in ${disease.seenYear}`;
  return isStrict
    ? `Keep ${hosts} out of ${bed.name} until ${disease.avoidUntilYear}. ${found}.`
    : `Another bed than ${bed.name} is safer for ${hosts} until ${disease.persistsUntilYear}. ${found}.`;
}

/** Where a family could go, a sentence each. */
export function familyWords(
  { group, here, good, isRest, patch, wait, infected }: FamilyLine,
  season: number,
  nameOf: (problemId: string) => string | undefined,
): string[] {
  const { crops } = rotationGroups[group];
  const backIn = [...new Set(wait.map((one) => one.backIn))].map(
    (year) => `${names(wait.flatMap((w) => (w.backIn === year ? w.bed : [])))} until ${year}`,
  );
  const isAny = here.length + patch.length + wait.length + infected.length === 0;
  // More names than that are harder to read than those that are left. A bed with a disease that
  // catches only some of the family is among the good ones, so it has to be named.
  const isShort =
    isRest && good.length > (isAny ? 1 : 4) && !infected.some(({ bed }) => good.includes(bed));
  return [
    ...infected.map((one) => infectedWords(one, crops, nameOf)),
    ...(here.length > 0 ? [`In ${season}: ${names(here)}.`] : []),
    ...(good.length > 0 && !isShort ? [`Good places: ${names(good)}.`] : []),
    ...(patch.length > 0 ? [`Fine too, after only a small patch: ${names(patch)}.`] : []),
    ...(backIn.length > 0 ? [`Better left for now: ${backIn.join(', ')}.`] : []),
    ...(isShort ? [isAny ? 'Good in any bed.' : 'Good in all the other beds.'] : []),
  ];
}

const leftOut = (beds: readonly Bed[], one: string, many: string): string =>
  beds.length === 1
    ? `${names(beds)} ${one}, so it is not counted.`
    : `${names(beds)} ${many}, so they are not counted.`;

/** What the advice cannot know, or leaves out. */
export function limitWords({
  season,
  since,
  blank,
  closed,
}: Pick<PlotRotation, 'season' | 'since' | 'blank' | 'closed'>): string[] {
  const [resting, full] = [true, false].map((rests) =>
    closed.flatMap((one) => (one.rests === rests ? one.bed : [])),
  );
  return [
    // The longest gap is three years, so it asks about the two seasons before.
    ...(since !== undefined && since > season - 2
      ? [`Nothing is written down before ${since}, and what grew then could change it.`]
      : []),
    ...(blank.length > 0
      ? [`Nothing at all is written down for ${names(blank)}, so what suits there is a guess.`]
      : []),
    ...(resting?.length ? [leftOut(resting, 'rests', 'rest')] : []),
    ...(full?.length
      ? [leftOut(full, 'is full of crops that stay', 'are full of crops that stay')]
      : []),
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
