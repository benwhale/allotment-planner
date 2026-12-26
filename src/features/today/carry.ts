/**
 * How many cans somebody can carry today, or how many minutes they have with the hose. The device
 * remembers it until the day is over, because a phone may close the app between two beds.
 */
import { useEffect, useState } from 'react';
import type { ISODate, Plot, WateringEvent, WateringMethod } from '@/domain/types';
import { unitsFor } from '@/domain/water';
import { localKey } from '@/env';
import { readPoured } from '@/services/water';

interface Choice {
  on: ISODate;
  /** Twenty cans are not twenty minutes. */
  method: WateringMethod;
  /** Null for as many as it takes. */
  units: number | null;
  /** The waterings that were there when they said so. Those do not count. */
  before: WateringEvent['id'][];
}

export interface Carry {
  /** Undefined until somebody has said it, that day. */
  units: number | null | undefined;
  /** How many of them there still are. */
  left: number;
  choose: (units: number | null) => Promise<void>;
}

function kept(): Choice | null {
  try {
    return JSON.parse(localStorage.getItem(localKey('carry')) ?? 'null');
  } catch {
    return null;
  }
}

function keep(choice: Choice): void {
  try {
    localStorage.setItem(localKey('carry'), JSON.stringify(choice));
  } catch {
    // Where storage is blocked or full, it lasts for as long as the screen is open.
  }
}

export function useCarry(
  on: ISODate,
  defaults: Plot['defaults'],
  /** Today so far, as the screen shows it. */
  poured: readonly WateringEvent[],
): Carry {
  const [choice, setChoice] = useState(kept);
  useEffect(() => {
    if (choice) keep(choice);
  }, [choice]);
  const method = defaults.wateringMethod;
  const isNow = choice?.on === on && choice.method === method;
  const units = isNow ? choice.units : undefined;
  const since = poured.filter(({ id }) => isNow && !choice.before.includes(id));
  const spent = since.reduce((sum, { litres }) => sum + unitsFor(litres, defaults), 0);
  return {
    units,
    left: Math.max(0, (units ?? Number.POSITIVE_INFINITY) - spent),
    choose: async (units) => {
      // The strip answers the finger at once, with what the screen shows.
      const chosen = { on, method, units, before: poured.map(({ id }) => id) };
      setChoice(chosen);
      // What was ticked a moment ago is not on the screen yet, and does not count either.
      const before = (await readPoured(on)).map(({ id }) => id);
      setChoice((now) => (now === chosen ? { ...chosen, before } : now));
    },
  };
}
