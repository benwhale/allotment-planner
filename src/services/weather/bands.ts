/** When frost is to be expected at the plot, as bands along the strip of a year. */
import { useMemo } from 'react';
import { usePlot } from '@/db';
import { addDays } from '@/domain/dates';
import { frostDates, frostRanges } from '@/domain/frost';
import type { ClimateStats, FrostSettings, ISODate } from '@/domain/types';
import type { FrostBand } from '@/ui/MonthStrip';
import { useWeather } from './hooks';

/**
 * Frost is usual until the last one of spring in half of the years, and it may still come until the
 * day after which nine years in ten had none on the ground, which is when the plan takes tender crops
 * to be safe. It is the same the other way round in autumn. Only what is
 * known of this place counts: the dates for the whole of the country are no reason for a band.
 */
export function frostBands(
  climate: ClimateStats | null | undefined,
  settings: FrostSettings | undefined,
  year: number,
): FrostBand[] {
  const { lastFrost, firstFrost } = settings?.override ?? {};
  const ranges = frostRanges(climate, settings?.microclimate ?? 'average', year);
  const { lastMedian, lastGrassSafe, firstSafe, firstMedian } = frostDates(climate, settings, year);
  const bands: FrostBand[] = [];
  const add = (risk: FrostBand['risk'], from: ISODate, to: ISODate) => {
    // Where most years have no frost, the usual date is the first or the last day of the year.
    if (from < to) bands.push({ risk, window: { from, to } });
  };
  if (ranges || lastFrost) {
    add('usual', `${year}-01-01`, lastMedian);
    add('may', addDays(lastMedian, 1), lastGrassSafe);
  }
  if (ranges || firstFrost) {
    add('may', firstSafe, addDays(firstMedian, -1));
    add('usual', firstMedian, `${year}-12-31`);
  }
  return bands;
}

export function useFrostBands(year: number): readonly FrostBand[] {
  const { climate } = useWeather();
  const settings = usePlot()?.frost;
  return useMemo(() => frostBands(climate, settings, year), [climate, settings, year]);
}
