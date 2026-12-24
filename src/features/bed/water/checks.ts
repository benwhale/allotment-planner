import type { SoilCheck, WateringEvent } from '@/domain/types';

/** For this long another answer puts the first one right. After that it is a new look at the soil. */
const STANDS_MS = 15 * 60_000;

const latest = <T extends SoilCheck | WateringEvent>(rows: readonly T[]) =>
  rows
    .filter((r) => r.deletedAt === null)
    .reduce<T | undefined>((a, b) => (a && a.createdAt > b.createdAt ? a : b), undefined);

/**
 * What the user has just found the soil to be. A while later, or once the bed has been watered, the
 * question is open again. The water engine goes by when a check was made, so that one in the evening
 * overrules rain that missed the plot.
 */
export function justFound(
  now: number,
  checks: readonly SoilCheck[],
  waterings: readonly WateringEvent[],
): SoilCheck | undefined {
  const check = latest(checks);
  const watered = latest(waterings);
  if (!check || now - check.createdAt >= STANDS_MS) return undefined;
  return watered && watered.createdAt > check.createdAt ? undefined : check;
}
