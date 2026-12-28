/** The addresses that the suggestions lead to. */
import { datesToText } from '@/domain/grow-list/dates-text';
import type { BedSuggestion } from '@/domain/suggest';

export const GAPS = '/plan/gaps';
export const pathToDraft = (season: number) => `/plan/draft?season=${season}`;

/** The planting form of the bed, filled in with what was suggested. */
export function pathToPlant(suggestion: BedSuggestion): string {
  const { bedId, crop, variety, item, packet, methodId, dated } = suggestion;
  const known = {
    do: 'plant',
    crop: crop.id,
    variety: variety?.id,
    item: item?.id,
    packet: packet?.id,
    method: methodId,
    // The form would look for a time by itself, and could find another one.
    dates: datesToText(dated),
  };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(known)) if (value) query.set(key, value);
  return `/plot/bed/${encodeURIComponent(bedId)}?${query}`;
}
