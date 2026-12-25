/** Which crops are known to do well on the same ground. */
import { GOOD_TOGETHER, type GoodTogether } from '../../data/tables/sharing';

export interface Partner {
  cropId: string;
  how: GoodTogether['how'];
  source: string;
}

function partners(pick: (group: GoodTogether) => readonly string[] | null): Partner[] {
  const found = new Map<string, Partner>();
  for (const group of GOOD_TOGETHER) {
    for (const cropId of pick(group) ?? []) {
      const { how, source } = group;
      if (!found.has(cropId)) found.set(cropId, { cropId, how, source });
    }
  }
  return [...found.values()];
}

/** What goes well among a crop, best known first. */
export const guestsFor = (hostCropId: string): Partner[] =>
  partners(({ hosts, guests }) => (hosts.includes(hostCropId) ? guests : null));

/** What a crop goes well among. */
export const hostsFor = (guestCropId: string): Partner[] =>
  partners(({ hosts, guests }) => (guests.includes(guestCropId) ? hosts : null));

export const goWellTogether = (hostCropId: string, guestCropId: string): boolean =>
  guestsFor(hostCropId).some((p) => p.cropId === guestCropId);
