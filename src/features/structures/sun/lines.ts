import { useMemo } from 'react';
import { litWords, sunlitShare, sunOfMonth } from '@/domain/influences';
import { capital, MONTH_NAMES } from '@/domain/reasons/format';
import type { BedLine, MapLayout } from '@/map/types';
import { midMonth, useSunChoice } from './choice';
import { sunOnBeds } from './hours';

/** The layer "Sun" in words, for the list of the plot, with the sunniest bed first. */
export function useSunLines(layout: MapLayout): readonly BedLine[] {
  const { month, hour } = useSunChoice();
  return useMemo(() => {
    const byHours = sunOnBeds(layout, month);
    const found = layout.beds.map((bed) => {
      if (hour === null) {
        const { hours = 0 } = byHours.get(bed.id) ?? {};
        return { bedId: bed.id, sun: hours, words: sunOfMonth(hours, month) };
      }
      const share = sunlitShare(bed, layout, midMonth(month), hour);
      const when = `at ${hour}:00 in ${MONTH_NAMES[month - 1]}`;
      return { bedId: bed.id, sun: share, words: `${capital(litWords(share))} ${when}` };
    });
    return found.sort((a, b) => b.sun - a.sun).map(({ bedId, words }) => ({ bedId, words }));
  }, [layout, month, hour]);
}
