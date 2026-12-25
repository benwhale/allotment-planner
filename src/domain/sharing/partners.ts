/** Which crops are known to do well on the same ground. */
import { GOOD_TOGETHER, type GoodTogether } from '../../data/tables/sharing';

export interface Partner extends Pick<GoodTogether, 'how' | 'source' | 'why'> {
  cropId: string;
}

function partners(pick: (group: GoodTogether) => readonly string[] | null): Partner[] {
  const found = new Map<string, Partner>();
  for (const group of GOOD_TOGETHER) {
    for (const cropId of pick(group) ?? []) {
      const { how, source, why } = group;
      if (!found.has(cropId)) found.set(cropId, { cropId, how, source, ...(why && { why }) });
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

/** What to know before any of these crops goes in among another. */
export const noteFor = (hostCropId: string, guestCropIds: readonly string[]): string | undefined =>
  GOOD_TOGETHER.find(
    ({ hosts, guests, note }) =>
      note && hosts.includes(hostCropId) && guests.some((id) => guestCropIds.includes(id)),
  )?.note?.text;

/** Whether two crops are known to do well together, in one of the two ways if that is given. */
export const goWellTogether = (
  hostCropId: string,
  guestCropId: string,
  how?: GoodTogether['how'],
): boolean =>
  guestsFor(hostCropId).some((p) => p.cropId === guestCropId && (!how || p.how === how));
