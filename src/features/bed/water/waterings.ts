import type { ISODate, WateringEvent } from '@/domain/types';

/** The last watering that was written down for a day. */
export const latestOn = (
  events: readonly WateringEvent[],
  date: ISODate,
): WateringEvent | undefined =>
  events
    .filter((e) => e.date === date && e.deletedAt === null)
    .toSorted((a, b) => a.createdAt - b.createdAt)
    .at(-1);
