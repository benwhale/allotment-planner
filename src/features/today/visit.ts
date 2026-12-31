/**
 * What was picked for the time that somebody has. It is picked once and kept for the day, so that a
 * job that is done leaves one less, and does not make room for another.
 */
import { useEffect, useState } from 'react';
import { type Agenda, onlyPicked, planVisit, type Visit } from '@/domain/tasks';
import type { ISODate, WateringEvent, WateringMethod } from '@/domain/types';
import { planRound, unitsFor } from '@/domain/water';
import type { Carry } from './carry';
import type { Day } from './day';
import { keep, kept } from './kept';

interface Choice extends Visit {
  on: ISODate;
  /** Twenty cans are not twenty minutes. */
  method: WateringMethod;
  minutes: number;
  /** The waterings that were there when they said so. Those do not count. */
  before: WateringEvent['id'][];
}

export interface VisitNow {
  minutes: number;
  keys: ReadonlySet<string>;
  passed: ReadonlySet<string>;
  /** The day with only what was picked. */
  agenda: Agenda;
  /** How many of the cans or minutes for watering there still are. */
  waterLeft: number;
}

export interface VisitChoice {
  /** Null until somebody has said, that day, how long they have. */
  visit: VisitNow | null;
  /** Null for as long as it takes. */
  choose: (minutes: number | null) => void;
}

export function useVisit(day: Day, carry: Carry): VisitChoice {
  const { today, plot, agenda, poured, thirsty, frost, names, records } = day;
  const { defaults } = plot;
  const [choice, setChoice] = useState(() => kept<Choice>('visit'));
  useEffect(() => keep('visit', choice), [choice]);
  const now = choice?.on === today && choice.method === defaults.wateringMethod ? choice : null;
  const keys = new Set(now?.keys);
  const spent = poured
    .filter(({ id }) => !now?.before.includes(id))
    .reduce((sum, { litres }) => sum + unitsFor(litres, defaults), 0);
  return {
    visit: now && {
      minutes: now.minutes,
      keys,
      passed: new Set(now.passed),
      agenda: onlyPicked(agenda, keys),
      waterLeft: Math.max(0, now.waterUnits - spent),
    },
    choose: (minutes) => {
      if (minutes === null) return setChoice(null);
      const all = planRound(thirsty, defaults);
      // Whoever has said how much to carry has decided on the watering.
      const said = carry.units === undefined ? null : Math.min(carry.left, all.units);
      const water = {
        units: said ?? all.units,
        urgentUnits: said ?? Math.min(all.urgentUnits, all.units),
      };
      setChoice({
        ...planVisit({ agenda, frost, water }, minutes, today, names, records, defaults),
        on: today,
        method: defaults.wateringMethod,
        minutes,
        before: poured.map(({ id }) => id),
      });
    },
  };
}
