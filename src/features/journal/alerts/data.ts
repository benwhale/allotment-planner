/** The warnings for today, and what it takes to put them into words. */
import { useMemo } from 'react';
import { builtInProblems, problemById } from '@/data/problems';
import { useCatalogue, usePlot, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import { alertPlants, alerts, meshedBeds } from '@/domain/problems';
import { describeReasons } from '@/domain/reasons';
import { latestDecisions, type PlotNames, type PlotOutlook, placePlantings } from '@/domain/tasks';
import type { Alert, ISODate, TaskState } from '@/domain/types';
import { useFrostDates, usePlotTime, useWeather } from '@/services/weather';

export interface Warnings {
  today: ISODate;
  /** The most severe comes first. */
  alerts: {
    alert: Alert;
    plants: string;
    why: string;
    /** Beds that are down as covered with the mesh that can come off. */
    meshedBedIds: string[];
  }[];
  taskStates: TaskState[];
}

/** Undefined while loading. */
export function useWarnings(): Warnings | undefined {
  const { date: today, hour } = usePlotTime();
  const plot = usePlot();
  const frost = useFrostDates(yearOf(today));
  const { days } = useWeather();
  const library = useCatalogue();
  const beds = useRows('beds');
  const plantings = useRows('plantings');
  const harvests = useRows('harvests');
  const taskStates = useRows('taskStates');
  const rainReadings = useRows('rainReadings');

  return useMemo(() => {
    if (!library || !beds || !plantings || !harvests || !taskStates || !rainReadings)
      return undefined;
    const outlook: PlotOutlook = {
      library,
      today,
      hour,
      frost,
      frostSettings: plot?.frost,
      weather: days.length > 0 ? days : undefined,
    };
    const placed = placePlantings({ beds, plantings, harvests }, outlook);
    const names: PlotNames = {
      bed: (id) => beds.find((bed) => bed.id === id)?.name,
      tree: () => undefined,
      crop: () => undefined,
    };
    return {
      today,
      taskStates,
      alerts: alerts(
        placed,
        builtInProblems,
        { ...outlook, rainReadings, timeZone: plot?.location?.timezone },
        latestDecisions(taskStates),
      ).map((alert) => ({
        alert,
        plants: alertPlants(alert, placed, names),
        meshedBedIds: meshedBeds(alert, placed),
        why: describeReasons(alert.reasons, {
          today,
          problem: (id) => problemById(id)?.name,
        }),
      })),
    };
  }, [
    library,
    beds,
    plantings,
    harvests,
    taskStates,
    rainReadings,
    today,
    hour,
    frost,
    plot,
    days,
  ]);
}
