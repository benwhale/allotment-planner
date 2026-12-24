/** Finding a packet in the box, and what a new packet is of, by the names that people type. */
import { searchCrops, varietyIn } from '@/data/crops';
import type { Packet } from '@/domain/seeds';
import type { Crop, Variety } from '@/domain/types';

/** The packets of a crop or a variety, in the order of the list. Slips are forgiven. */
export function packetsNamed(packets: readonly Packet[], search: string): readonly Packet[] {
  if (!search.trim()) return packets;
  // Each packet stands in as a crop with one variety, because its variety may not be in the library.
  const byCrop = new Map(
    packets.map((packet): [Crop, Packet] => {
      const { id, varietyName } = packet.packet;
      return [
        { ...packet.crop, varieties: varietyName ? [{ id, name: varietyName }] : [] },
        packet,
      ];
    }),
  );
  const found = new Set(
    searchCrops([...byCrop.keys()], search).map(({ crop }) => byCrop.get(crop)),
  );
  return packets.filter((packet) => found.has(packet));
}

/** What a packet may be of. */
export interface Suggestion {
  crop: Crop;
  varietyName?: string;
  /** The library does not know this variety. It is named as it was typed. */
  isNew?: boolean;
}

/** More of them than this are not read, and drawing them slows down the typing. */
const MOST = 30;

/** What is printed on the packet leads to its crop and variety, best match first. */
export function suggestionsFor(crops: readonly Crop[], typed: string): Suggestion[] {
  if (!typed.trim()) return [];
  return searchCrops(crops, typed)
    .flatMap(({ crop }): Suggestion[] => {
      const known = varietiesNamed(crop, typed);
      if (known.length > 0) return known.map(({ name }) => ({ crop, varietyName: name }));
      const name = varietyIn(typed, crop);
      return [name ? { crop, varietyName: name, isNew: true } : { crop }];
    })
    .slice(0, MOST);
}

/** The varieties of a crop whose own name was typed, with or without that of the crop. */
function varietiesNamed(crop: Crop, typed: string): Variety[] {
  const search = (aliases: string[]) => {
    const apart = crop.varieties.map((variety) => ({ ...crop, aliases, varieties: [variety] }));
    return searchCrops(apart, typed).flatMap(({ variety }) => variety ?? []);
  };
  const found = search(crop.aliases);
  // Carrots are also called Nantes carrots, which must not hide the variety ‘Nantes 2’.
  return found.length > 0 ? found : search([]);
}
