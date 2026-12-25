/** What the strip of the year and its mode go by. */
import { useMemo } from 'react';
import { usePlot } from '@/db';
import type { ISODate } from '@/domain/types';
import { useMapStore } from '@/map';
import { useWeather } from '@/services/weather';
import type { FrostBand } from '@/ui/MonthStrip';
import { frostBands } from './frost';

/** The tool that has the plot on another day, in the address: `#/plot?tool=date`. */
export const DATE_TOOL = 'date';

export function useFrostBands(year: number): readonly FrostBand[] {
  const { climate } = useWeather();
  const settings = usePlot()?.frost;
  return useMemo(() => frostBands(climate, settings, year), [climate, settings, year]);
}

/** Shows the plot on a day. The map has none of its own when that is today. */
export const showDay = (day: ISODate, today: ISODate): void =>
  useMapStore.getState().setDate(day === today ? null : day);
