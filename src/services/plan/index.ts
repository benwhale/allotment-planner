/** What the screens that plan read together, kept up to date. Undefined while loading. */
import { useMemo } from 'react';
import type { Catalogue } from '@/data/crops';
import { useLayout, usePlot, useRows } from '@/db';
import type { PlotRecords } from '@/domain/grow-list/beds';
import type { PlanRows } from '@/domain/grow-list/season';

/** What is on the grow list and what is planted. */
export function usePlanRows(): PlanRows | undefined {
  const items = useRows('growItems');
  const plantings = useRows('plantings');
  const beds = useRows('beds');
  return useMemo(
    () => items && plantings && beds && { items, plantings, beds },
    [items, plantings, beds],
  );
}

/** What is on record about the beds, to say which of them suits a crop. */
export function usePlotRecords(catalogue: Catalogue | undefined): PlotRecords | undefined {
  const layout = useLayout();
  const plantings = useRows('plantings');
  const harvests = useRows('harvests');
  const amendments = useRows('amendments');
  const problemLogs = useRows('problemLogs');
  return useMemo(() => {
    if (!catalogue || !layout || !plantings || !harvests || !amendments || !problemLogs) {
      return undefined;
    }
    const { crop, variety } = catalogue;
    return { ...layout, plantings, harvests, amendments, problemLogs, crop, variety };
  }, [catalogue, layout, plantings, harvests, amendments, problemLogs]);
}

/** How many people the plot feeds. Undefined where nobody has said. */
export const useHousehold = (): number | undefined => usePlot()?.household;
