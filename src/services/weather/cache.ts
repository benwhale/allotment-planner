/** Where the weather is kept between visits. */
import type { AllotmentDb, Repo } from '@/db';
import type { ClimateStats, WeatherDay } from '@/domain/types';
import { isDemoHost } from '@/env';

export interface WeatherCache {
  load(placeKey: string): Promise<{ days: WeatherDay[]; climate: ClimateStats | null }>;
  saveDays(days: WeatherDay[]): Promise<void>;
  saveClimate(stats: ClimateStats): Promise<void>;
}

export function databaseCache(
  db: AllotmentDb,
  repo: Pick<Repo, 'putWeatherDays' | 'putClimateStats'>,
): WeatherCache {
  return {
    async load(placeKey) {
      const [days, climate] = await Promise.all([
        db.weatherDays.where('key').startsWith(`${placeKey}:`).sortBy('date'),
        db.climateStats.get(placeKey),
      ]);
      return { days, climate: climate ?? null };
    },
    saveDays: (days) => repo.putWeatherDays(days),
    saveClimate: (stats) => repo.putClimateStats(stats),
  };
}

/**
 * For raw.githack.com. The keys of cached days contain the rounded location, and storage there is
 * shared with other people's pages, so nothing is kept (docs/03-architecture.md §7).
 */
export const noCache: WeatherCache = {
  load: async () => ({ days: [], climate: null }),
  saveDays: async () => undefined,
  saveClimate: async () => undefined,
};

export const cacheFor = (hostname: string, ...where: Parameters<typeof databaseCache>) =>
  isDemoHost(hostname) ? noCache : databaseCache(...where);
