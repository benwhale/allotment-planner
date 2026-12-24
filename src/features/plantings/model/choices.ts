/** The crops to choose from, with when each can be started and whether it suits the bed. */
import { type CropMatch, searchCrops } from '@/data/crops';
import { daysBetween, yearOf } from '@/domain/dates';
import {
  type BedHistory,
  type RotationCheck,
  rotationCheck,
  type SoilDisease,
} from '@/domain/rotation';
import {
  type CropChoice,
  firstStage,
  lastStartDate,
  nextPlan,
  seasonYearOf,
  stageWords,
  startWindow,
} from '@/domain/schedule';
import type { Crop, CropMethod, DateWindow, FrostDates, ISODate, Variety } from '@/domain/types';
import { usualMethod } from './propose';
import { aboutWords, dayWords } from './words';

export interface CropOption {
  crop: Crop;
  /** Set when a search found the variety and not just the crop. */
  variety: Variety | undefined;
  /** How it is best started from now. */
  method: CropMethod;
  /** The days on which that is worth doing, in the season that is open or opens next. */
  window: DateWindow;
  isOpen: boolean;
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
  const method = usualMethod({ crop, variety }, ctx);
  const choice: CropChoice = { crop, variety, method };
  const window = nextWindow(choice, frost, today);
  const plan = nextPlan(choice, frost, today);
  const candidate = {
    crop,
    year: seasonYearOf(plan) ?? yearOf(today),
    from: (plan.plantOut ?? plan.sowDirect)?.from ?? null,
    to: plan.clear?.to ?? null,
    ...(variety && { variety }),
  };
  return {
    crop,
    variety,
    method,
    window,
    isOpen: window.from <= today,
    rotation: rotationCheck(candidate, history, diseases),
  };
}

/** The season for starting a crop that is open on a day, or else the next one. */
export function nextWindow(choice: CropChoice, frost: FrostDates, today: ISODate): DateWindow {
  for (let year = yearOf(today) - 1; ; year++) {
    const last = lastStartDate(choice, frost, year);
    if (last >= today) return { from: startWindow(choice, frost, year).from, to: last };
  }
}

/** From here on the exact last day matters more than the time of the month. */
const CLOSING_DAYS = 14;

/** 'Sow outdoors now, until late Mar' or 'Sow indoors from mid Feb' */
export function startWords(
  { crop, method, window, isOpen }: Pick<CropOption, 'crop' | 'method' | 'window' | 'isOpen'>,
  today: ISODate,
): string {
  const { todo } = stageWords(firstStage(method), crop, method);
  if (!isOpen) return `${todo} from ${aboutWords(window.from, today)}`;
  const isClosing = daysBetween(today, window.to) <= CLOSING_DAYS;
  return `${todo} now, until ${isClosing ? dayWords(window.to, today) : aboutWords(window.to, today)}`;
}
