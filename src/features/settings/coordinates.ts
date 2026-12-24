import { DEFAULT_TIME_ZONE } from '@/domain/dates';
import type { PlotLocation } from '@/domain/types';
import { roundCoordinate } from '@/services/geocoding';

const isInBritain = (lat: number, lon: number): boolean =>
  lat > 49 && lat < 61 && lon > -8.7 && lon < 2;

/** One angle: 50.12, -1.98, 1.98° W or 50°7'12"N. The sign or the letter may give the side. */
const ANGLE = String.raw`(-?\d{1,3}(?:\.\d+)?)\s*°?\s*(?:(\d{1,2}(?:\.\d+)?)\s*')?\s*(?:(\d{1,2}(?:\.\d+)?)\s*")?\s*([NSEW])?`;
const PAIR = new RegExp(`^${ANGLE}\\s*[,;\\s]\\s*${ANGLE}$`, 'i');

function readAngle([degrees, minutes = '0', seconds = '0', side = '']: (string | undefined)[]) {
  const size = Math.abs(Number(degrees)) + Number(minutes) / 60 + Number(seconds) / 3600;
  const letter = side.toUpperCase();
  const isNegative = degrees?.startsWith('-') || letter === 'S' || letter === 'W';
  return { value: isNegative ? -size : size, letter };
}

/**
 * Reads a position in the ways map apps copy it: "50.12, -1.98", "50.12° N, 1.98° W" or
 * 50°7'12"N 1°58'48"W. Null when it is not a place on Earth.
 */
export function parseCoordinates(text: string): { lat: number; lon: number } | null {
  const plain = text
    .replace(/[−–]/g, '-')
    .replace(/[′’‘]/g, "'")
    .replace(/[″”“]|''/g, '"')
    .replace(/[()]/g, ' ')
    .trim();
  const match = PAIR.exec(plain);
  if (!match) return null;
  let [lat, lon] = [readAngle(match.slice(1, 5)), readAngle(match.slice(5, 9))];
  // Longitude first: the letters say so, or it is a place in Britain only that way round.
  const isSwapped = /[EW]/.test(lat.letter) || /[NS]/.test(lon.letter);
  if (isSwapped || (!isInBritain(lat.value, lon.value) && isInBritain(lon.value, lat.value))) {
    [lat, lon] = [lon, lat];
  }
  if (/[EW]/.test(lat.letter) || /[NS]/.test(lon.letter)) return null;
  if (Math.abs(lat.value) > 90 || Math.abs(lon.value) > 180) return null;
  return { lat: roundCoordinate(lat.value), lon: roundCoordinate(lon.value) };
}

/** A place with no name from a service. The British Isles keep UK time wherever the phone is. */
export function unnamedLocation(
  lat: number,
  lon: number,
  deviceZone: string | undefined,
): PlotLocation {
  return {
    lat: roundCoordinate(lat),
    lon: roundCoordinate(lon),
    timezone: isInBritain(lat, lon) ? DEFAULT_TIME_ZONE : (deviceZone ?? DEFAULT_TIME_ZONE),
  };
}
