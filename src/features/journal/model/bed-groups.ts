import { capital } from '@/domain/reasons';

export interface BedGroup {
  label: string;
  ids: string[];
}

/** More than these are slower to read than the beds themselves. */
const MOST_CROPS = 4;

/** Beds that are often ticked together: all of them, and those with the same crop. */
export function bedGroups(beds: readonly { id: string; nouns: readonly string[] }[]): BedGroup[] {
  const byNoun = new Map<string, string[]>();
  for (const { id, nouns } of beds) {
    for (const noun of nouns) byNoun.set(noun, [...(byNoun.get(noun) ?? []), id]);
  }
  const crops = [...byNoun]
    // One in every bed would be the same as all of them.
    .filter(([, ids]) => ids.length > 1 && ids.length < beds.length)
    .sort(([a, some], [b, others]) => others.length - some.length || a.localeCompare(b))
    .slice(0, MOST_CROPS);
  return [
    { label: 'All beds', ids: beds.map(({ id }) => id) },
    ...crops.map(([noun, ids]) => ({ label: capital(noun), ids })),
  ];
}
