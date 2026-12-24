/** Place-name search with Open-Meteo (https://open-meteo.com/en/docs/geocoding-api). No key. */
import { z } from 'zod';
import type { PlotLocation } from '../../domain/types';

const URL_BASE = 'https://geocoding-api.open-meteo.com/v1/search';

// `results` is missing altogether when nothing matches.
const ResponseSchema = z.object({
  results: z
    .array(
      z.object({
        id: z.number(),
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        elevation: z.number().optional(),
        timezone: z.string().optional(),
        admin1: z.string().optional(),
        admin2: z.string().optional(),
        country: z.string().optional(),
      }),
    )
    .default([]),
});

export interface Place {
  id: number;
  name: string;
  /** Tells places with the same name apart: "Solihull, England". */
  detail: string;
  location: PlotLocation;
}

/** Four decimals is about ten metres: enough for a plot, and no more than is needed. */
export const roundCoordinate = (n: number): number => Math.round(n * 10_000) / 10_000;

/** UK places by name. The service does not know postcodes. */
export async function searchPlaces(
  name: string,
  signal?: AbortSignal,
  request: typeof fetch = fetch,
): Promise<Place[]> {
  const query = new URLSearchParams({
    name: name.trim(),
    count: '8',
    language: 'en',
    format: 'json',
    countryCode: 'GB',
  });
  const response = await request(`${URL_BASE}?${query}`, { signal });
  if (!response.ok) throw new Error(`Place search answered ${response.status}`);
  const { results } = ResponseSchema.parse(await response.json());
  return results.map((r) => {
    const detail = [r.admin2, r.admin1, r.country]
      .filter((part, i, all) => part && part !== r.name && all.indexOf(part) === i)
      .slice(0, 2)
      .join(', ');
    return {
      id: r.id,
      name: r.name,
      detail,
      location: {
        lat: roundCoordinate(r.latitude),
        lon: roundCoordinate(r.longitude),
        elevationM: r.elevation,
        label: r.name,
        timezone: r.timezone ?? 'Europe/London',
      },
    };
  });
}
