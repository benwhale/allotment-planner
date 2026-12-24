import type { ISODate, SoilCheck, WateringEvent } from '@/domain/types';

/** What the user last found the soil to be today, unless it has been watered since. */
export function checkOn(
  date: ISODate,
  checks: readonly SoilCheck[],
  waterings: readonly WateringEvent[],
): SoilCheck | undefined {
  const last = <T extends SoilCheck | WateringEvent>(rows: readonly T[]) =>
    rows
      .filter((r) => r.date === date && r.deletedAt === null)
      .reduce<T | undefined>((a, b) => (a && a.createdAt > b.createdAt ? a : b), undefined);
  const check = last(checks);
  const watered = last(waterings);
  return check && watered && watered.createdAt > check.createdAt ? undefined : check;
}
