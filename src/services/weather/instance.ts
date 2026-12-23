/** The app's one weather service. Tests make their own with `createWeatherService`. */
import { db, repo } from '@/db';
import { cacheFor } from './cache';
import { openMeteo } from './open-meteo';
import { createWeatherService } from './service';

export const weatherSource = openMeteo.attribution;

export const weatherService = createWeatherService({
  provider: openMeteo,
  cache: cacheFor(globalThis.location?.hostname ?? '', db, repo),
});
