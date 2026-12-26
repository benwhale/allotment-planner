/** Varieties that people file under a crop they do not belong to, and where they belong. */

const REFILED = [
  // Broccoli crossed with Chinese kale. Before it had a crop of its own, calabrese was the nearest.
  {
    from: 'calabrese',
    name: /\btenderette\b/i,
    cropId: 'summer-sprouting-broccoli',
    varietyId: 'tenderette',
  },
] as const;

export interface Filed {
  cropId: string;
  varietyId?: string | undefined;
  varietyName?: string | undefined;
}

/**
 * The crop that a variety belongs to, and its id in the library, or null when it is filed rightly.
 * The ways of growing have the same ids in both crops, so a planting keeps its own.
 */
export function refiled({ cropId, varietyId, varietyName }: Filed) {
  const named = varietyName ?? varietyId ?? '';
  const found = REFILED.find(({ from, name }) => from === cropId && name.test(named));
  return found ? { cropId: found.cropId, varietyId: found.varietyId } : null;
}
