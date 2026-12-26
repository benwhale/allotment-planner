/** The warnings for today, and what it takes to put them into words. */
import { useMemo } from 'react';
import { builtInProblems, problemById } from '@/data/problems';
import { usePlot, useRows, useSetting } from '@/db';
import { alertPlants, alerts, meshedBeds } from '@/domain/problems';
import { describeReasons } from '@/domain/reasons';
import { latestDecisions, type PlotNames } from '@/domain/tasks';
import type { Alert, ISODate, TaskState } from '@/domain/types';
import { usePlaced } from '../data';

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

const problem = (id: string) => problemById(id)?.name;

/** Undefined while loading. */
export function useWarnings(): Warnings | undefined {
  const plot = usePlaced();
  const timeZone = usePlot()?.location?.timezone;
  const beds = useRows('beds');
  const taskStates = useRows('taskStates');
  const rainReadings = useRows('rainReadings');
  const windUnit = useSetting('windUnit');
  return useMemo(() => {
    if (!plot || !beds || !taskStates || !rainReadings) return undefined;
    const { placed, outlook } = plot;
    const { today } = outlook;
    const names: PlotNames = {
      bed: (id) => beds.find((bed) => bed.id === id)?.name,
      tree: () => undefined,
      crop: () => undefined,
    };
    const decisions = latestDecisions(taskStates);
    return {
      today,
      taskStates,
      alerts: alerts(
        placed,
        builtInProblems,
        { ...outlook, rainReadings, timeZone },
        decisions,
      ).map((alert) => ({
        alert,
        plants: alertPlants(alert, placed, names),
        meshedBedIds: meshedBeds(alert, placed),
        why: describeReasons(alert.reasons, { today, problem, windUnit }),
      })),
    };
  }, [plot, beds, taskStates, rainReadings, timeZone, windUnit]);
}
