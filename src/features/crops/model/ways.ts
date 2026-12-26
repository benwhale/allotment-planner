/** The ways of growing a crop, each with its year on this plot. */
import { daysBetween, onYear, yearOf } from '@/domain/dates';
import { formatRange } from '@/domain/reasons';
import {
  type CropChoice,
  frostInYear,
  harvestWords,
  isPerennial,
  isSeasonTooShort,
  nextStart,
  perennialSeasons,
  resolveMethod,
  type Start,
  stageWords,
  usualMethod,
  withVariety,
} from '@/domain/schedule';
import type { DateWindow, FrostDates, ISODate, StageKey } from '@/domain/types';
import type { YearBar } from '@/ui/YearChart';

export interface Way extends Start {
  /** The plot's frosts leave no time for it. */
  isTooShort: boolean;
  bars: YearBar[];
}

/** Every way of growing a crop: first the one to take from here on, then the soonest to start. */
export function waysToGrow(
  { crop, variety }: Pick<CropChoice, 'crop' | 'variety'>,
  frost: FrostDates,
  today: ISODate,
): Way[] {
  const usual = usualMethod({ crop, variety }, frost, today);
  const rank = (way: Way) => (way.method === usual ? 0 : way.isTooShort ? 2 : 1);
  return crop.methods
    .map((method) => {
      const start = nextStart({ crop, variety, method }, frost, today);
      const choice = { crop, variety, method };
      // Its last day decides whose season it is: seed for spring can be sown just before new year.
      const year = yearOf(start.window.to);
      const isTooShort = isSeasonTooShort(choice, frost, yearOf(start.window.from));
      return { ...start, isTooShort, bars: barsOf(choice, frost, year) };
    })
    .sort((a, b) => rank(a) - rank(b) || a.window.from.localeCompare(b.window.from));
}

/** What lasts this long has no time of year to name. */
const MOST_OF_YEAR_DAYS = 330;

const about = (when: DateWindow) =>
  daysBetween(when.from, when.to) < MOST_OF_YEAR_DAYS
    ? formatRange(when, { about: true })
    : 'most of the year';

function barsOf(choice: CropChoice, frost: FrostDates, year: number): YearBar[] {
  const { crop, variety, method } = choice;
  const plan = resolveMethod(choice, frost, year);
  const bar = (stage: StageKey, look: YearBar['look']): YearBar[] => {
    const when = plan[stage];
    if (!when) return [];
    const label = stageWords(stage, crop, method).todo;
    return [{ label, when: about(when), look, windows: [when] }];
  };
  return [
    ...bar('sowIndoors', 'indoors'),
    ...bar('sowDirect', 'outdoors'),
    ...bar('plantOut', 'outdoors'),
    ...harvestBar(choice, plan, year),
    ...(withVariety(crop, variety).hardiness === 'hardy' ? [] : [frostBar(frost)]),
  ];
}

/** The whole time in which a crop is picked, or when a green manure is cut down. */
function harvestBar(
  { crop, variety, method }: CropChoice,
  { firstHarvest, lastHarvest, clear }: ReturnType<typeof resolveMethod>,
  year: number,
): YearBar[] {
  if (isPerennial(crop)) {
    const seasons = perennialSeasons(crop, variety).map(([from, to]) => ({
      from: onYear(from, year),
      to: onYear(to, from <= to ? year : year + 1),
    }));
    const when = seasons.map(about).join(' and ');
    return [{ label: harvestWords(crop).verb, when, look: 'harvest', windows: seasons }];
  }
  const season = firstHarvest
    ? { from: firstHarvest.from, to: (lastHarvest ?? firstHarvest).to }
    : clear;
  if (!season) return [];
  const label = firstHarvest ? harvestWords(crop).verb : stageWords('clear', crop, method).todo;
  return [{ label, when: about(season), look: 'harvest', windows: [season] }];
}

/** Why a tender crop waits: from the first frost of autumn to the last one that is likely. */
function frostBar(frost: FrostDates): YearBar {
  const spring = frostInYear(frost, yearOf(frost.lastSafe) + 1).lastGrassSafe;
  const when = { from: frost.firstSafe, to: spring };
  return { label: 'Frost', when: about(when), look: 'frost', windows: [when] };
}
