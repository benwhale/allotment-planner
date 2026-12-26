/** What the strip of the year and its mode go by. */
import type { ISODate } from '@/domain/types';
import { useMapStore } from '@/map';

/** The tool that has the plot on another day, in the address: `#/plot?tool=date`. */
export const DATE_TOOL = 'date';

export { useFrostBands } from '@/services/weather';

/** Shows the plot on a day. The map has none of its own when that is today. */
export const showDay = (day: ISODate, today: ISODate): void =>
  useMapStore.getState().setDate(day === today ? null : day);
