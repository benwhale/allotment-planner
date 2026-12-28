/** The crops to choose from for a season, so that a list can be filled without typing. */
import { type CropMatch, searchCrops } from '@/data/crops';
import { outlookFor, plantedItems } from '@/domain/grow-list';
import { type HowMuch, plantsEach } from '@/domain/grow-list/numbers';
import { currentPlan } from '@/domain/grow-list/season';
import { usualRepeat } from '@/domain/grow-list/stand';
import { amountWords, usualWords } from '@/domain/grow-list/words';
import { isPerennial, titleOf } from '@/domain/schedule';
import { isUsable, type Packet, usualPacket, varietyOn } from '@/domain/seeds';
import { isForBeds } from '@/domain/spacing';
import { type DraftInput, USUAL_CROPS } from '@/domain/suggest';
import type { Crop, GrowItem } from '@/domain/types';

/** A crop to tap, with the variety that goes without saying. */
export interface Offer extends Pick<GrowItem, 'varietyId' | 'varietyName'> {
  crop: Crop;
  /** It is about this variety, and not just any of the crop. */
  isOfVariety?: boolean;
}

export interface OfferGroup {
  id: 'box' | 'last' | 'usual' | 'found';
  title: string;
  offers: Offer[];
}

export interface Offers {
  groups: OfferGroup[];
  /** They are in a bed for the season already, or are planned for one. */
  planned: Crop[];
  /** They were, and the bed is gone. */
  homeless: Crop[];
}

/** What the list has of it for the season, without what has become a planting. */
export function listedAs(
  { crop, varietyId, isOfVariety }: Offer,
  { items, records, season }: Pick<DraftInput, 'items' | 'records' | 'season'>,
): GrowItem[] {
  const planted = plantedItems(records.plantings);
  return items.filter(
    (item) =>
      item.cropId === crop.id &&
      item.seasonYear === season &&
      !planted.has(item.id) &&
      (!isOfVariety || item.varietyId === varietyId),
  );
}

export const offerName = ({ crop, varietyName, isOfVariety }: Offer): string =>
  titleOf(crop, isOfVariety ? varietyName : undefined);

/**
 * What there is seed of, what grew on the plot the year before, and what most plots have. A crop is
 * in the first of them that it belongs to. What the season has in a bed already is in none.
 */
export function offersFor(
  crops: readonly Crop[],
  packets: readonly Packet[],
  { items, records, season, frost, today }: DraftInput,
): Offers {
  const { placed } = currentPlan({ ...records, items }, records.crop, today);
  const present = placed.filter(
    ({ crop, season: from }) => from === season || (isPerennial(crop) && from < season),
  );
  const cropsIn = (some: typeof present) =>
    [...new Map(some.map(({ crop }) => [crop.id, crop])).values()].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  const seen = new Set(present.map(({ crop }) => crop.id));
  const byName = (a: Offer, b: Offer) => a.crop.name.localeCompare(b.crop.name);
  const group = (id: OfferGroup['id'], title: string, offers: Offer[]): OfferGroup => {
    const fresh = offers.filter(({ crop }) => {
      if (seen.has(crop.id) || !isForBeds(crop)) return false;
      seen.add(crop.id);
      return true;
    });
    return { id, title, offers: fresh.sort(byName) };
  };

  const good = packets.filter(isUsable);
  const inBox = good.map(({ crop }): Offer => {
    const packet = usualPacket(
      good.filter((one) => one.crop.id === crop.id),
      '',
    );
    return { crop, ...(packet && varietyOn(packet)) };
  });
  const lastYear = records.plantings.flatMap(({ cropId, seasonYear }): Offer[] => {
    const crop = records.crop(cropId);
    const isAgain = crop && !isPerennial(crop) && crop.category !== 'green-manure';
    return isAgain && seasonYear === season - 1 ? [{ crop }] : [];
  });
  const isInTime = (crop: Crop) =>
    outlookFor({ crop, variety: undefined }, { seasonYear: season }, frost, today).seasonYear <=
    season;
  const usual = crops.filter((crop) => USUAL_CROPS.has(crop.id) && isInTime(crop));
  const groups = [
    group('box', 'From your seed box', inBox),
    group('last', `You grew in ${season - 1}`, lastYear),
    group(
      'usual',
      'Popular on allotments',
      usual.map((crop) => ({ crop })),
    ),
  ];
  return {
    groups: groups.filter(({ offers }) => offers.length > 0),
    planned: cropsIn(present.filter(({ bedName }) => bedName !== null)),
    homeless: cropsIn(present.filter(({ bedName }) => bedName === null)),
  };
}

const MOST_FOUND = 12;

/** What a search finds, of all that grows in a bed. */
export const offersNamed = (crops: readonly Crop[], search: string): Offer[] =>
  searchCrops(crops, search)
    .filter(({ crop }: CropMatch) => isForBeds(crop))
    .slice(0, MOST_FOUND)
    .map(({ crop, variety }) =>
      variety
        ? { crop, varietyId: variety.id, varietyName: variety.name, isOfVariety: true }
        : { crop },
    );

/**
 * '6 plants, for about 11 kg.', and 'About half a bed, about 10 plants.' for a crop that goes by the
 * ground. `plants` is what an ordinary bed takes of it.
 */
export function howMuchWords(
  { crop, item }: { crop: Crop; item: HowMuch },
  plants: number | null,
  household: number | undefined,
): string {
  const ground = amountWords(crop, item, household);
  const each = plantsEach(crop, item, household);
  if (each !== null) {
    const all = each * (item.succession ? usualRepeat(crop).times : 1);
    const isTooMany = plants !== null && plants < all * 0.85;
    const usual = usualWords(crop, item, household);
    return [ground, isTooMany && `A bed holds about ${plants}.`, usual].filter(Boolean).join(' ');
  }
  if (plants === null || !ground) return ground;
  const count = plants === 1 ? '1 plant' : `about ${plants} plants`;
  return item.succession ? `${ground} In all ${count}.` : `${ground.slice(0, -1)}, ${count}.`;
}
