/** How fast time goes for a crop: by the day, or by how warm it is where it stands. */
import { addDays } from '../dates';
import { type ScheduleContext, withVariety } from '../schedule';
import type { Cover, CropMethod, ISODate } from '../types';
import type { Growing, Warmth, YearKind } from '../weather';
import type { Outside } from './ending';
import type { OwnRecord } from './record';

export interface ForecastContext extends ScheduleContext, Outside {
  /** Null until the history of the place has loaded. Then a day is a day, however warm. */
  warmth?: Warmth | null | undefined;
  /** How the crop has done here in the seasons before. */
  record?: OwnRecord | undefined;
}

export interface Pace {
  /** When a crop is so many usual days further than it was on a date. */
  after: (from: ISODate, days: number, year?: YearKind) => ISODate;
  /** The same for a sum of warmth, where a source says how much it takes. */
  reaching: ((from: ISODate, sum: number, days: number, year?: YearKind) => ISODate) | null;
}

const BY_DAYS: Pace = { after: (from, days) => addDays(from, days), reaching: null };

/** Under glass it is warmer than any forecast says, and nobody knows by how much. */
const LIKE_OUTSIDE: readonly Cover[] = ['open', 'mesh', 'fleece', 'cloche'];

/** From what warmth a crop grows when the library does not say (research 10 §5.2). */
const TENDER_BASE_C = 10;
const HARDY_BASE_C = 4.4;

function growingOf({ crop, variety }: ScheduleContext): Growing {
  if (crop.thermal) return crop.thermal;
  const isTender = withVariety(crop, variety).hardiness === 'tender';
  return { baseC: isTender ? TENDER_BASE_C : HARDY_BASE_C };
}

/** Only a crop that warmth brings on goes by the weather, and only where the weather reaches it. */
export const goesByWarmth = (
  { pace = 'warmth' }: Pick<CropMethod, 'pace'>,
  { cover = 'open' }: Pick<ForecastContext, 'cover'>,
): boolean => pace === 'warmth' && LIKE_OUTSIDE.includes(cover);

export function paceOf(method: Pick<CropMethod, 'pace'>, ctx: ForecastContext): Pace {
  const { warmth } = ctx;
  if (!warmth || !goesByWarmth(method, ctx)) return BY_DAYS;
  const growing = growingOf(ctx);
  return {
    after: (from, days, year) =>
      days > 0 ? warmth.after(from, days, growing, year) : addDays(from, days),
    reaching: ctx.crop.thermal
      ? (from, sum, days, year) => warmth.reaching(from, sum, days, growing, year)
      : null,
  };
}
