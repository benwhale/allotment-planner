/** The crops to choose from for a season, so that a list can be filled without typing. */
import { type CropMatch, searchCrops } from '@/data/crops';
import { outlookFor, plantedItems } from '@/domain/grow-list';
import { type HowMuch, plantsEach, tooFewWords } from '@/domain/grow-list/numbers';
import { currentPlan } from '@/domain/grow-list/season';
import { amountWords, usualWords } from '@/domain/grow-list/words';
import { type CropResult, isOnlyPlanned, resultsUntil } from '@/domain/results';
import { isPerennial, titleOf } from '@/domain/schedule';
import { isUsable, type Packet, usualPacket, varietyOn } from '@/domain/seeds';
import { isForBeds } from '@/domain/spacing';
import { type DraftInput, isShort, type PlantsIn, USUAL_CROPS } from '@/domain/suggest';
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

/** A crop with how it did the last time. */
export interface Known extends Offer {
  result: CropResult;
}

export interface Offers {
  /** What was grown this season or the one before, and has a result. What failed comes first. */
  known: Known[];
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

const OUTCOMES: readonly CropResult['outcome'][] = ['failed', 'partly', 'well', 'grown'];

/**
 * How things went last time, what there is seed of, what else grew on the plot the year before, and
 * what most plots have. A crop is in the first of them that it belongs to, but one that went somehow
 * last time is in the seed box too. What the season has in a bed already is in none.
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
  // They stay in the seed box as well, so that "Add all" there leaves none out. Their variety comes
  // from it, as it does for the others.
  const known = [...resultsUntil(season, records).values()]
    .filter(({ crop, season: year }) => {
      return year >= season - 1 && !seen.has(crop.id) && isForBeds(crop);
    })
    .map((result): Known => {
      const { crop } = result;
      return { ...(inBox.find((offer) => offer.crop.id === crop.id) ?? { crop }), result };
    })
    .sort(
      (a, b) =>
        OUTCOMES.indexOf(a.result.outcome) - OUTCOMES.indexOf(b.result.outcome) || byName(a, b),
    );
  const box = group('box', 'From your seed box', inBox);
  for (const { crop } of known) seen.add(crop.id);
  const lastYear = records.plantings.flatMap((row): Offer[] => {
    const crop = records.crop(row.cropId);
    const isAgain = crop && !isPerennial(crop) && crop.category !== 'green-manure';
    return isAgain && row.seasonYear === season - 1 && !isOnlyPlanned(row) ? [{ crop }] : [];
  });
  const isInTime = (crop: Crop) =>
    outlookFor({ crop, variety: undefined }, { seasonYear: season }, frost, today).seasonYear <=
    season;
  const usual = crops.filter((crop) => USUAL_CROPS.has(crop.id) && isInTime(crop));
  const groups = [
    box,
    group(
      'last',
      known.length > 0 ? `Also grown in ${season - 1}` : `You grew in ${season - 1}`,
      lastYear,
    ),
    group(
      'usual',
      'Popular on allotments',
      usual.map((crop) => ({ crop })),
    ),
  ];
  return {
    known,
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
 * '12 plants, for about 16 cobs.', and 'About half a bed, about 10 plants.' for a crop that goes by the
 * ground. `inBed` is what an ordinary bed takes of it.
 */
export function howMuchWords(
  { crop, item }: { crop: Crop; item: HowMuch },
  inBed: PlantsIn | null,
  household: number | undefined,
): string {
  const ground = amountWords(crop, item, household);
  const each = plantsEach(crop, item, household);
  if (each !== null) {
    const most =
      inBed && isShort(inBed.plants, inBed.asked) && `A bed holds about ${inBed.plants}.`;
    const usual = usualWords(crop, item, household);
    return [ground, most, tooFewWords(crop, each), usual].filter(Boolean).join(' ');
  }
  const plants = inBed?.plants ?? null;
  if (plants === null || !ground) return ground;
  const count = plants === 1 ? '1 plant' : `about ${plants} plants`;
  return item.succession ? `${ground} In all ${count}.` : `${ground.slice(0, -1)}, ${count}.`;
}
