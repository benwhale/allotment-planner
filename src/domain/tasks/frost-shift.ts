/** Whether the forecast has moved the frost since the user last looked. */
import { frostOutlook, nightLow, nightsAhead } from '../frost';
import type { FrostSeen, ISODate } from '../types';
import { endOfTonight, type FrostWatch, plantsAtRisk } from './frost-watch';
import type { Placed, PlotOutlook } from './gather';

export interface FrostShift {
  /** The night that was warned of before, by the morning that it ends on. */
  date: ISODate;
  isTonight: boolean;
  /**
   * `milder`: it would no longer harm anything, because it is warmer, or because cloud or wind keep
   * the ground from freezing. `sooner`: a frost has come up before it.
   */
  kind: 'milder' | 'sooner';
  /** How cold it was to be, and how cold it is to be now. */
  tMinC: number;
  nowC: number;
  /** The first night that would harm something now. Null when there is none. */
  next: ISODate | null;
}

export interface FrostLook {
  /** To be remembered for the next look. Null when what is remembered still holds. */
  news: FrostSeen | null;
  /** What has changed today, or null. */
  shift: FrostShift | null;
}

interface Look {
  plantings: readonly Placed[];
  outlook: PlotOutlook;
  /** From `frostRisks`, for the same plantings and outlook. */
  risks: readonly FrostWatch[];
  plotAt: number;
  /** When the forecast was fetched. */
  forecastAt: number | null;
}

/**
 * Compares the forecast with the one that was seen last. Both are read for the plants that are out
 * today, so that a crop that was planted, cleared or covered since does not pass for a change in the
 * weather. Nor does a night that has only now come within the week ahead. What has changed is told
 * for the rest of that day.
 */
export function lookAtFrost(
  seen: FrostSeen | null,
  { plantings, outlook, risks, plotAt, forecastAt }: Look,
): FrostLook {
  const { weather, today, hour = 12, frostSettings: frost } = outlook;
  if (!weather || forecastAt === null) return { news: null, shift: null };

  const known = seen?.plotAt === plotAt ? seen : null;
  // Another tab has a newer one, and is the one to speak of it.
  if (known && forecastAt < known.forecastAt) return { news: null, shift: null };
  const { to: until } = nightsAhead(today, { hour });
  const isNews = !known || forecastAt > known.forecastAt || until > known.until;

  const tonight = endOfTonight({ date: today, hour });
  const ahead = risks.filter(({ when }) => when !== 'last-night').map(({ night }) => night.date);
  const next = ahead[0] ?? null;
  const before = known?.nights.find(
    (night) => night.date >= tonight && plantsAtRisk(plantings, night).length > 0,
  );
  const hasMoved = isNews && before !== undefined && before.date !== next;
  const latest = hasMoved ? { ...before, on: today } : known?.shift;
  const shift = latest?.on === today && latest.date >= tonight ? latest : null;

  const nights = frostOutlook(weather, today, { hour, ...(frost && { frost }) });
  const news = isNews
    ? {
        plotAt,
        forecastAt,
        until,
        nights: nights.map(({ date, tMinC }) => ({ date, tMinC })),
        shift,
      }
    : null;

  const day = shift && weather.find(({ date }) => date === shift.date);
  if (!shift || !day) return { news, shift: null };
  const { date, tMinC } = shift;
  const nowC = nightLow(day, frost);
  const night = { date, isTonight: date === tonight, tMinC, nowC, next };
  if (next !== null && next < date) return { news, shift: { ...night, kind: 'sooner' } };
  // The frost that had gone may be back, or what it would have harmed may have been cleared.
  if (ahead.includes(date) || plantsAtRisk(plantings, shift).length === 0)
    return { news, shift: null };
  return { news, shift: { ...night, kind: 'milder' } };
}
