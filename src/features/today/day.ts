/** The day, worked out once for all the blocks on the screen. */
import { createContext, use, useEffect, useMemo, useState } from 'react';
import { useSetting } from '@/db';
import { yearOf } from '@/domain/dates';
import type { ReasonNames } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import {
  type Agenda,
  agenda,
  type FrostLook,
  type FrostWatch,
  frostRisks,
  frostWatch,
  lookAtFrost,
  type MonthJobs,
  monthJobs,
  outdatedTaps,
  type PlotNames,
  type PlotOutlook,
  placePlantings,
  plotTasks,
} from '@/domain/tasks';
import type { FrostSeen, ISODate, Plot, WateringEvent } from '@/domain/types';
import { type AdvisedBedWater, byDryness, isUrgentServed } from '@/domain/water';
import { useForecasts } from '@/services/forecast';
import { usePlotWater } from '@/services/water';
import { useFrostDates, usePlotTime, useWeather } from '@/services/weather';
import { type Records, useRecords } from './records';
import type { Ticks } from './use-held';

export interface Day {
  today: ISODate;
  /** The hour now at the plot, 0 to 23. */
  hour: number;
  plot: Plot;
  records: Records;
  names: PlotNames;
  /** The same names, for the sentences that give reasons. */
  reasonNames: ReasonNames;
  agenda: Agenda;
  /** The general jobs of the month. */
  month: MonthJobs;
  /** The frost to speak of, unless it has been dealt with. */
  frost: FrostWatch | null;
  /** How the forecast of frost has changed since the last look. */
  frostLook: FrostLook & {
    comparedWith: FrostSeen | null;
    forecastAt: number | null;
    /** What was dealt with for nights that have turned mild since. */
    outdated: string[];
  };
  /** The beds to water, driest first. */
  thirsty: AdvisedBedWater[];
  /** Beds that would be among them if rain were not on its way. */
  waiting: AdvisedBedWater[];
  /** What was poured today. */
  poured: readonly WateringEvent[];
  /** Whether everything that could not wait for water has had its soak today. */
  isServed: boolean;
}

/** The day as the screen shows it, with what has just been ticked off. */
export const DayContext = createContext<(Day & { ticks: Ticks }) | null>(null);

export function useDay() {
  const day = use(DayContext);
  if (!day) throw new Error('This is for the blocks on Today');
  return day;
}

/** Nobody waits longer than this for the weather. Without it nothing is held back for it. */
const WAIT_MS = 1000;

/** Undefined while loading. The weather comes with the rest, unless it takes too long. */
export function useWorkedOutDay(): Day | undefined {
  const { date: today, hour } = usePlotTime();
  const records = useRecords();
  const weather = useWeather();
  const frost = useFrostDates(yearOf(today));
  const water = usePlotWater();
  const forecasts = useForecasts()?.of;
  const frostSeen = useSetting('frostSeen');
  const isPatient = !useElapsed(WAIT_MS);

  const day = useMemo(() => {
    if (!records?.plot || frostSeen === undefined) return undefined;
    const { plot, library, taskStates } = records;
    const outlook: PlotOutlook = {
      library,
      today,
      hour,
      frost,
      frostSettings: plot.frost,
      weather: weather.days.length > 0 ? weather.days : undefined,
      forecasts,
    };
    const names = namesIn(records);
    const plantings = placePlantings(records, outlook);
    const risks = frostRisks(plantings, outlook);
    const look = {
      plantings,
      outlook,
      risks,
      plotAt: plot.updatedAt,
      forecastAt: weather.updatedAt,
    };
    const dealtWith = new Set(taskStates.map(({ taskKey }) => taskKey));
    return {
      today,
      hour,
      plot,
      records,
      names,
      reasonNames: { ...reasonNamesIn(records, names), today },
      agenda: agenda(plotTasks(records, outlook), taskStates, today, names),
      month: monthJobs({ ...records, plot }, outlook),
      frost: frostWatch(risks, (key) => dealtWith.has(key)),
      frostLook: {
        ...lookAtFrost(frostSeen, look),
        comparedWith: frostSeen,
        forecastAt: weather.updatedAt,
        outdated: outdatedTaps([...dealtWith], risks, outlook),
      },
    };
  }, [records, today, hour, frost, weather.days, weather.updatedAt, forecasts, frostSeen]);

  const beds = useMemo(() => {
    const all = byDryness(water.beds.values());
    const advised = (...actions: AdvisedBedWater['advice']['action'][]) =>
      all.filter(({ advice }) => actions.includes(advice.action));
    return {
      thirsty: advised('water'),
      waiting: advised('hold-off', 'maybe-rain'),
      poured: water.poured,
      isServed: isUrgentServed(all),
    };
  }, [water.beds, water.poured]);

  const isEarly = isPatient && (weather.status === 'loading' || water.status === 'loading');
  return useMemo(() => (day && !isEarly ? { ...day, ...beds } : undefined), [day, isEarly, beds]);
}

function useElapsed(ms: number): boolean {
  const [isOver, setIsOver] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsOver(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return isOver;
}

function namesIn({ beds, trees, plantings, library }: Records): PlotNames {
  const bedNames = new Map(beds.map((bed) => [bed.id, bed.name]));
  const treeOf = new Map(trees.map((tree) => [tree.id, tree]));
  const cropIds = new Map(plantings.map((planting) => [planting.id, planting.cropId]));
  return {
    bed: (id) => bedNames.get(id),
    tree: (id) => treeOf.get(id)?.name,
    crop: ({ plantingId, treeId }) => {
      const cropId = plantingId ? cropIds.get(plantingId) : treeOf.get(treeId ?? '')?.cropId;
      return cropId ? library.crop(cropId) : undefined;
    },
  };
}

function reasonNamesIn({ areas, library }: Records, names: PlotNames): ReasonNames {
  const sentenceStart = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
  return {
    crop: (id) => library.crop(id)?.name,
    crops: (id) => {
      const crop = library.crop(id);
      return crop && cropNoun(crop);
    },
    planting: (plantingId) => {
      const crop = names.crop({ plantingId });
      return crop && sentenceStart(cropNoun(crop));
    },
    tree: names.tree,
    area: (id) => areas.find((area) => area.id === id)?.name,
  };
}
