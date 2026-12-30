/** Which crops are known to do well on the same ground. */
import { GOOD_NEIGHBOURS, GOOD_TOGETHER, type GoodTogether } from '../../data/tables/sharing';

export interface Partner
  extends Pick<GoodTogether, 'how' | 'source' | 'why' | 'helps' | 'isTradition'> {
  cropId: string;
}

function partners(pick: (group: GoodTogether) => readonly string[] | null): Partner[] {
  const found = new Map<string, Partner>();
  for (const group of GOOD_TOGETHER) {
    for (const cropId of pick(group) ?? []) {
      const { how, source, why, helps, isTradition } = group;
      if (!found.has(cropId)) {
        found.set(cropId, {
          ...{ cropId, how, source },
          ...(why && { why }),
          ...(helps && { helps }),
          ...(isTradition && { isTradition }),
        });
      }
    }
  }
  return [...found.values()];
}

/**
 * How many of a flower go in for the sake of a crop. Undefined for one that is grown for itself, which
 * has as much room as there is.
 */
export function helpersFor(
  { helps }: Pick<Partner, 'helps'>,
  hostPlants: number | undefined,
): number | undefined {
  if (!helps) return undefined;
  const { onePer, least, most } = helps;
  return Math.min(most, Math.max(least, Math.round((hostPlants ?? 0) / onePer)));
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

/** What a crop gains from standing beside another, on ground of its own. Undefined for most. */
export const neighbourWords = (cropId: string, besideId: string): string | undefined =>
  GOOD_NEIGHBOURS.find(({ crops, beside }) => crops.includes(cropId) && beside.includes(besideId))
    ?.why;

/** Whether something that is known to help a crop is grown for it, and not only by tradition. */
export const isKnownToHelp = (hostCropId: string, guestCropId: string): boolean =>
  guestsFor(hostCropId).some((p) => p.cropId === guestCropId && p.helps && !p.isTradition);

/** Whether there is anything that is known to help a crop. */
export const hasKnownHelp = (hostCropId: string): boolean =>
  guestsFor(hostCropId).some((p) => Boolean(p.helps) && !p.isTradition);

/** Whether a crop is grown among another only because gardeners have long done so. */
export const isByTradition = (hostCropId: string, guestCropId: string): boolean =>
  guestsFor(hostCropId).some((p) => p.cropId === guestCropId && p.isTradition);

/** Whether that is for two crops side by side. */
export const isNeighbourByTradition = (one: string, other: string): boolean =>
  GOOD_NEIGHBOURS.some(
    ({ crops, beside, isTradition }) =>
      isTradition &&
      ((crops.includes(one) && beside.includes(other)) ||
        (crops.includes(other) && beside.includes(one))),
  );

/** Whether either of two crops does better beside the other. */
export const areGoodNeighbours = (one: string, other: string): boolean =>
  Boolean(neighbourWords(one, other) ?? neighbourWords(other, one));
