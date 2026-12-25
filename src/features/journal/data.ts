/** What the journal, the forms and the warnings read, joined and kept up to date. */
import { useMemo } from 'react';
import { useCatalogue, usePlot, useRemoved, useRows } from '@/db';
import { addDays, yearOf } from '@/domain/dates';
import { expectationOf, isInBed, statusOf } from '@/domain/schedule';
import { type Placed, type PlotOutlook, placePlantings } from '@/domain/tasks';
import { useFrostDates, usePlotTime, useWeather } from '@/services/weather';
import type { JournalRecords } from './model/entries';

/** Everything that was written down. Undefined while loading, as with every hook here. */
export function useJournal(): JournalRecords | undefined {
  const library = useCatalogue();
  const beds = useRows('beds');
  const trees = useRows('trees');
  const plantings = useRows('plantings');
  const harvests = useRows('harvests');
  const amendments = useRows('amendments');
  const problemLogs = useRows('problemLogs');
  const notes = useRows('notes');
  const goneBeds = useRemoved('beds');
  const goneTrees = useRemoved('trees');
  const gonePlantings = useRemoved('plantings');
  return useMemo(() => {
    if (!library || !beds || !trees || !plantings) return undefined;
    if (!harvests || !amendments || !problemLogs || !notes) return undefined;
    if (!goneBeds || !goneTrees || !gonePlantings) return undefined;
    const removed = { beds: goneBeds, trees: goneTrees, plantings: gonePlantings };
    return { library, beds, trees, plantings, harvests, amendments, problemLogs, notes, removed };
  }, [
    library,
    beds,
    trees,
    plantings,
    harvests,
    amendments,
    problemLogs,
    notes,
    goneBeds,
    goneTrees,
    gonePlantings,
  ]);
}

/** Every planting with what its dates depend on, and the weather over it. */
export function usePlaced(): { placed: Placed[]; outlook: PlotOutlook } | undefined {
  const { date: today, hour } = usePlotTime();
  const frostSettings = usePlot()?.frost;
  const frost = useFrostDates(yearOf(today));
  const { days } = useWeather();
  const library = useCatalogue();
  const beds = useRows('beds');
  const plantings = useRows('plantings');
  const harvests = useRows('harvests');
  return useMemo(() => {
    if (!library || !beds || !plantings || !harvests) return undefined;
    const weather = days.length > 0 ? days : undefined;
    const outlook: PlotOutlook = { library, today, hour, frost, frostSettings, weather };
    return { placed: placePlantings({ beds, plantings, harvests }, outlook), outlook };
  }, [library, beds, plantings, harvests, today, hour, frost, frostSettings, days]);
}

/** How long after a crop was cleared somebody may still write down what it gave, or what it had. */
const LATELY_DAYS = 14;

/**
 * Whether it stands in its bed now, so that it can be picked, or have something wrong with it. Or
 * did until lately, because clubroot is found when the cabbages come up.
 */
export function isGrowing({ planting, ctx }: Placed): boolean {
  const status = statusOf(planting, ctx.today, ctx.crop, ctx.variety);
  const { clear } = planting.actual;
  if (status === 'cleared' && clear) return clear >= addDays(ctx.today, -LATELY_DAYS);
  return status !== 'failed' && status !== 'cleared' && isInBed(expectationOf(planting, ctx));
}
