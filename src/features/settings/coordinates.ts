import { DEFAULT_TIME_ZONE } from '@/domain/dates';
import type { PlotLocation } from '@/domain/types';
import { roundCoordinate } from '@/services/geocoding';

/** Reads "50.12, -1.98" as map apps copy it. Null when it is not a place on Earth. */
export function parseCoordinates(text: string): { lat: number; lon: number } | null {
  const match = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*$/.exec(
    text,
  );
  if (!match) return null;
  const [lat, lon] = [Number(match[1]), Number(match[2])];
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat: roundCoordinate(lat), lon: roundCoordinate(lon) };
}

/** A place with no name from a service. The British Isles keep UK time wherever the phone is. */
export function unnamedLocation(
  lat: number,
  lon: number,
  deviceZone: string | undefined,
): PlotLocation {
  const inBritain = lat > 49 && lat < 61 && lon > -8.7 && lon < 2;
  return {
    lat: roundCoordinate(lat),
    lon: roundCoordinate(lon),
    timezone: inBritain ? DEFAULT_TIME_ZONE : (deviceZone ?? DEFAULT_TIME_ZONE),
  };
}
