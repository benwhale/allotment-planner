/** The crops to choose from, with when each can be started and whether it suits the bed. */
import { type CropMatch, searchCrops } from '@/data/crops';
import { yearOf } from '@/domain/dates';
import { outlookFor, plantedItems } from '@/domain/grow-list';
import {
  type BedHistory,
  type RotationCheck,
  type RotationLevel,
  rotationCheck,
  type SoilDisease,
} from '@/domain/rotation';
import { nextPlan, nextStart, type Plan, type Start, seasonYearOf } from '@/domain/schedule';
import { isForBeds } from '@/domain/spacing';
import type { Crop, FrostDates, GrowItem, ISODate, Planting, Variety } from '@/domain/types';
import type { Growing } from './grown';

/** In the order in which the crops are offered. */
const levels: readonly RotationLevel[] = ['ok', 'caution', 'avoid'];

export interface CropOption extends Start {
  crop: Crop;
  /** Set when a search found the variety and not just the crop. */
  variety: Variety | undefined;
  /** Whether it may follow what grew here. */
  rotation: RotationCheck;
}

export interface OptionContext {
  frost: FrostDates;
  today: ISODate;
  history: BedHistory;
  diseases: readonly SoilDisease[];
}

/** Crops that match a search, best first. With nothing typed, every crop by when it can start. */
export function cropOptions(
  crops: readonly Crop[],
  query: string,
  ctx: OptionContext,
): CropOption[] {
  const options = searchCrops(crops.filter(isForBeds), query).map((match) => optionFor(match, ctx));
  if (query.trim()) return options;
  return options.sort(
    (a, b) =>
      Number(b.isOpen) - Number(a.isOpen) ||
      levels.indexOf(a.rotation.level) - levels.indexOf(b.rotation.level) ||
      (a.isOpen ? 0 : a.window.from.localeCompare(b.window.from)) ||
      a.crop.name.localeCompare(b.crop.name, 'en-GB'),
  );
}

function optionFor({ crop, variety }: CropMatch, ctx: OptionContext): CropOption {
  const { frost, today } = ctx;
  const start = nextStart({ crop, variety }, frost, today);
  const plan = nextPlan({ crop, variety, method: start.method }, frost, today);
  return { ...start, crop, variety, rotation: rotationFor({ crop, variety }, plan, ctx) };
}

/** Whether a crop may follow what grew here, when it is planned like this. */
function rotationFor(
  { crop, variety }: CropMatch,
  plan: Plan,
  { today, history, diseases }: OptionContext,
): RotationCheck {
  const candidate = {
    crop,
    year: seasonYearOf(plan) ?? yearOf(today),
    from: (plan.plantOut ?? plan.sowDirect)?.from ?? null,
    to: plan.clear?.to ?? null,
    ...(variety && { variety }),
  };
  return rotationCheck(candidate, history, diseases);
}

/** A crop on the grow list that has no bed yet. */
export interface ListedOption extends Pick<CropOption, 'crop' | 'variety' | 'rotation'> {
  item: GrowItem;
  /** 'Sow indoors in March' */
  words: string;
}

/** Those of the grow list that a search for a crop or a variety is about as well. */
export function listedAmong(
  listed: readonly ListedOption[],
  found: readonly Pick<CropOption, 'crop' | 'variety'>[],
  query: string,
): ListedOption[] {
  const words = query.trim().toLocaleLowerCase('en-GB');
  return listed.filter(({ item, crop }) => {
    // One that the library does not know is found by its name.
    if (item.varietyName?.toLocaleLowerCase('en-GB').includes(words)) return true;
    const match = found.find((option) => option.crop.id === crop.id);
    return match && (!match.variety || !item.varietyName || match.variety.id === item.varietyId);
  });
}

/** What the grow list still has for a bed, in the order in which it is started. */
export function listedOptions(
  items: readonly GrowItem[],
  plantings: readonly Pick<Planting, 'growItemId'>[],
  catalogue: Growing['catalogue'],
  ctx: OptionContext,
): ListedOption[] {
  const planted = plantedItems(plantings);
  const options = items.flatMap((item) => {
    const crop = catalogue.crop(item.cropId);
    if (!crop || !isForBeds(crop) || planted.has(item.id)) return [];
    const variety = catalogue.variety(crop.id, item.varietyId);
    const next = outlookFor({ crop, variety }, item, ctx.frost, ctx.today);
    // It was wanted for a season that is over by now.
    if (next.seasonYear > item.seasonYear) return [];
    const rotation = rotationFor({ crop, variety }, next.plan, ctx);
    return [{ item, crop, variety, words: next.words, rotation, from: next.start.from }];
  });
  return options.sort((a, b) => a.from.localeCompare(b.from));
}
