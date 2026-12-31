/** What the shopping list is worked out from, kept up to date. Undefined while loading. */
import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import { useCatalogue, usePlot, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import { type BuyLine, shoppingList } from '@/domain/shopping';
import type { ISODate, TaskState } from '@/domain/types';
import { useFrostDates } from '@/services/weather';

export interface Shopping {
  lines: BuyLine[];
  taskStates: readonly TaskState[];
  today: ISODate;
}

export function useShopping(): Shopping | undefined {
  const today = useToday();
  const library = useCatalogue();
  const frost = useFrostDates(yearOf(today));
  const plot = usePlot();
  const beds = useRows('beds');
  const plantings = useRows('plantings');
  const harvests = useRows('harvests');
  const amendments = useRows('amendments');
  const packets = useRows('seedPackets');
  const growItems = useRows('growItems');
  const taskStates = useRows('taskStates');
  return useMemo(() => {
    if (plot === undefined || !library || !beds || !plantings || !harvests) return undefined;
    if (!amendments || !packets || !growItems || !taskStates) return undefined;
    if (!plot) return { lines: [], taskStates, today };
    const records = {
      ...{ plot, beds, plantings, harvests, amendments },
      ...{ packets, growItems, taskStates },
    };
    return { lines: shoppingList(records, { library, today, frost }), taskStates, today };
  }, [
    today,
    library,
    frost,
    plot,
    beds,
    plantings,
    harvests,
    amendments,
    packets,
    growItems,
    taskStates,
  ]);
}
