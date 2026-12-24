/** The crops to choose from, with when each can be started and whether it suits the bed. */
import { type CropMatch, searchCrops } from '@/data/crops';
import { yearOf } from '@/domain/dates';
import {
  type BedHistory,
  type RotationCheck,
  rotationCheck,
  type SoilDisease,
} from '@/domain/rotation';
import { nextPlan, nextStart, type Start, seasonYearOf } from '@/domain/schedule';
import type { Crop, FrostDates, ISODate, Variety } from '@/domain/types';

export { nextWindow } from '@/domain/schedule';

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

/** Trees are placed on the plot itself, not in a bed. */
export const isForBeds = (crop: Crop): boolean => crop.glyph !== 'tree';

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
      Number(a.rotation.level === 'avoid') - Number(b.rotation.level === 'avoid') ||
      (a.isOpen ? 0 : a.window.from.localeCompare(b.window.from)) ||
      a.crop.name.localeCompare(b.crop.name, 'en-GB'),
  );
}

function optionFor({ crop, variety }: CropMatch, ctx: OptionContext): CropOption {
  const { frost, today, history, diseases } = ctx;
  const start = nextStart({ crop, variety }, frost, today);
  const plan = nextPlan({ crop, variety, method: start.method }, frost, today);
  const candidate = {
    crop,
    year: seasonYearOf(plan) ?? yearOf(today),
    from: (plan.plantOut ?? plan.sowDirect)?.from ?? null,
    to: plan.clear?.to ?? null,
    ...(variety && { variety }),
  };
  return {
    ...start,
    crop,
    variety,
    rotation: rotationCheck(candidate, history, diseases),
  };
}
