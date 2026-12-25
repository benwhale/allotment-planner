/**
 * How good the contents of a packet still are, judged for the next time that they can be sown or
 * planted. It is a judgement and not a verdict, so every state comes with its reasons.
 */
import { daysBetween, monthOf, yearOf } from '../dates';
import { bestWays, nextWindow, suitedWays } from '../schedule';
import type { Crop, DateWindow, FrostDates, ISODate, New, Reason, SeedPacket } from '../types';
import { isUsedUp, type Stock, stockIn, varietyOf, waysFrom } from './stock';

/** From best to worst. */
const STATES = ['good', 'use-this-year', 'test-first', 'replace'] as const;
export type PacketState = (typeof STATES)[number];

export interface Judgement {
  state: PacketState;
  reasons: Reason[];
  /** The next day on which it can be sown or planted, which is what it is judged for. */
  nextUse: ISODate;
}

/** What is asked about: some of a crop, or of one variety of it. */
export interface Kept {
  crop: Crop;
  varietyId?: string | undefined;
  stock: Stock;
}

/** Good enough to sow or plant without a second thought. */
export const isUsable = ({ state }: Pick<Judgement, 'state'>): boolean =>
  state === 'good' || state === 'use-this-year';

export function packetState(
  packet: New<SeedPacket>,
  crop: Crop,
  frost: FrostDates,
  today: ISODate,
): Judgement {
  const kept: Kept = { crop, varietyId: packet.varietyId, stock: stockIn(packet, crop) };
  const nextUse = nextUseOf(kept, frost, today);
  if (isUsedUp(packet)) {
    const reason = { kind: 'seed-stock', unit: packet.unit ?? kept.stock, left: 'empty' } as const;
    return { state: 'replace', reasons: [reason], nextUse };
  }
  const verdict =
    kept.stock === 'seeds'
      ? judgeSeed(packet, crop, nextUse, today)
      : judgePlanted(packet, { ...kept, stock: kept.stock }, nextUse, frost);
  return { ...verdict, nextUse };
}

type Verdict = Pick<Judgement, 'state' | 'reasons'>;

/** How long most seed keeps, for a crop that has no figure of its own. */
const MOST_SEED_YEARS: [number, number] = [2, 3];
/** For this long the user's own test counts for more than the year on the packet. */
const TEST_HOLDS_DAYS = 365;

function judgeSeed(packet: New<SeedPacket>, crop: Crop, nextUse: ISODate, today: ISODate): Verdict {
  const { packedYear, sowBy, testedOn } = packet;
  if (testedOn && daysBetween(testedOn, today) <= TEST_HOLDS_DAYS) {
    return { state: 'use-this-year', reasons: [{ kind: 'seed-test', date: testedOn }] };
  }
  const keepsYears = crop.seedLifeYears ?? MOST_SEED_YEARS;
  const ageYears = packedYear === undefined ? undefined : Math.max(0, yearOf(nextUse) - packedYear);
  const age: Reason = {
    kind: 'seed-age',
    cropId: crop.id,
    keepsYears,
    ...(ageYears !== undefined && { ageYears }),
    ...(!crop.seedLifeYears && { general: true }),
  };
  if (!sowBy) return { state: stateAt(ageYears, keepsYears), reasons: [age] };

  const when = sowBy < today ? 'past' : sowBy < nextUse ? 'soon' : 'ahead';
  const date: Reason = { kind: 'seed-sow-by', date: sowBy, when };
  if (when === 'ahead') {
    return ageYears === undefined
      ? { state: 'good', reasons: [date] }
      : { state: stateAt(ageYears, keepsYears), reasons: [age, date] };
  }
  const worse = STATES.indexOf(stateAt(ageYears, keepsYears)) + 1;
  return {
    state: STATES[Math.max(worse, STATES.indexOf('test-first'))] ?? 'replace',
    reasons: ageYears === undefined ? [date] : [date, age],
  };
}

/** By the age that the seed will have, and how long that of the crop usually keeps. */
function stateAt(
  years: number | undefined,
  [short, typical]: readonly [number, number],
): PacketState {
  if (years === undefined) return 'good';
  // Seed that keeps for a year has nothing left to test after it.
  if (years > typical || (years === typical && typical <= 1)) return 'replace';
  if (years === typical) return 'test-first';
  // A last good year always comes before the tests, also where the two figures are the same.
  return years >= Math.min(short, typical - 1) ? 'use-this-year' : 'good';
}

/** Sets, tubers, cloves and plants keep for one planting season, and there is nothing to test. */
function judgePlanted(
  packet: New<SeedPacket>,
  kept: Kept & { stock: Exclude<Stock, 'seeds'> },
  nextUse: ISODate,
  frost: FrostDates,
): Verdict {
  const season = { kind: 'seed-season', cropId: kept.crop.id, unit: kept.stock } as const;
  const { packedYear, sowBy, testedOn } = packet;
  const vouchedFor = testedOn && plantingSeasonEnd(kept, frost, testedOn);
  if (testedOn && vouchedFor && nextUse <= vouchedFor) {
    return {
      state: 'use-this-year',
      reasons: [
        { kind: 'seed-test', date: testedOn },
        { ...season, plantBy: vouchedFor, over: false },
      ],
    };
  }
  if (sowBy) {
    return nextUse <= sowBy
      ? { state: 'good', reasons: [{ ...season, plantBy: sowBy, over: false }] }
      : { state: 'replace', reasons: [{ ...season, over: true }] };
  }
  if (packedYear === undefined) return { state: 'good', reasons: [season] };
  const over = !isForSeasonOf(packedYear, kept, nextUse, frost);
  return { state: over ? 'replace' : 'good', reasons: [{ ...season, over }] };
}

/** Whether what was bought in a year is meant for this planting: that year's, or the spring after. */
function isForSeasonOf(year: number, kept: Kept, planting: ISODate, frost: FrostDates): boolean {
  if (yearOf(planting) <= year) return true;
  if (yearOf(planting) > year + 1 || !isSpring(planting)) return false;
  const summer = `${year}-07-01`;
  return windowsOf(kept, frost, summer).some(({ from }) => from >= summer && yearOf(from) === year);
}

const isSpring = (date: ISODate) => monthOf(date) < 7;

/** When each way of using it is next worth starting. */
const windowsOf = (
  { crop, varietyId, stock }: Kept,
  frost: FrostDates,
  today: ISODate,
  only = suitedWays,
): DateWindow[] => {
  const variety = varietyOf(crop, { varietyId });
  const methods = [...waysFrom(crop, stock)];
  return only({ crop: { ...crop, methods }, variety }).map((method) =>
    nextWindow({ crop, variety, method }, frost, today),
  );
};

/**
 * The next day on which it can be sown or planted. That is today while a season is open. What the
 * variety is not meant for only counts then: beans for autumn do not have to be good by spring.
 */
export function nextUseOf(kept: Kept, frost: FrostDates, today: ISODate): ISODate {
  const isOpen = windowsOf(kept, frost, today).some(({ from }) => from <= today);
  const first = windowsOf(kept, frost, today, bestWays)
    .map(({ from }) => from)
    .sort()[0];
  return isOpen || !first ? today : first;
}

/**
 * The last day of the planting season that is open or comes next. Autumn and the spring after it are
 * one season, because what was bought for the one still does for the other.
 */
export function plantingSeasonEnd(kept: Kept, frost: FrostDates, today: ISODate): ISODate {
  const start = nextUseOf(kept, frost, today);
  const summer = `${yearOf(start) + (isSpring(start) ? 0 : 1)}-07-01`;
  const ends = windowsOf(kept, frost, today)
    .filter(({ from }) => from < summer)
    .map(({ to }) => to);
  return ends.sort().at(-1) ?? start;
}

/**
 * The dates for a packet that is bought today. It is for the next sowing: parsnip seed bought in
 * December is for the spring, and dated this year it would be too old for that at once. What keeps
 * for one season only also gets its last day, which the year alone does not tell.
 */
export function datesOfNew(
  kept: Kept,
  frost: FrostDates,
  today: ISODate,
): Pick<SeedPacket, 'packedYear' | 'sowBy'> {
  return {
    packedYear: yearOf(nextUseOf(kept, frost, today)),
    ...(kept.stock !== 'seeds' && { sowBy: plantingSeasonEnd(kept, frost, today) }),
  };
}
