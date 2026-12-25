/** What is in the beds on a day, and how far back and ahead there is anything to see. */
import { yearOf } from '@/domain/dates';
import { treesIn } from '@/domain/influences';
import type { Amendment, Bed, ISODate, Tree } from '@/domain/types';
import type { Grown } from '../model/grown';

/** Whether a planting is in the ground on a day, as the map draws it. */
export function isThereOn({ ground }: Grown, date: ISODate): boolean {
  if (!ground || (ground.from !== null && date < ground.from)) return false;
  return ground.until === null || date < ground.until;
}

/** In how many beds nothing stands on a day, which are those that the map draws without a crop. */
export function emptyOn(
  { beds, trees }: { beds: readonly Bed[]; trees: readonly Tree[] },
  grown: readonly Grown[],
  date: ISODate,
): number {
  const inUse = new Set(grown.filter((g) => isThereOn(g, date)).map((g) => g.planting.bedId));
  return beds.filter((bed) => !inUse.has(bed.id) && treesIn(bed, trees).length === 0).length;
}

export interface Span {
  /** The first day on which anything was logged. Null when nothing was. */
  since: ISODate | null;
  /** The first and the last year that are worth looking at. */
  years: readonly [number, number];
}

/** From the first year on record to the next year, or as far ahead as there is a plan. */
export function spanOf(
  grown: readonly Grown[],
  amendments: readonly Pick<Amendment, 'date'>[],
  today: ISODate,
): Span {
  const planted = grown.flatMap(({ ground }) => ground?.from ?? []);
  const days = [...planted, ...amendments.map(({ date }) => date)].sort();
  const [first, last] = [days[0], days.at(-1)];
  const year = yearOf(today);
  return {
    since: first !== undefined && first <= today ? first : null,
    years: [
      first === undefined ? year : Math.min(year, yearOf(first)),
      Math.max(year + 1, last === undefined ? 0 : yearOf(last)),
    ],
  };
}
