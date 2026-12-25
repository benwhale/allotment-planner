/**
 * How many cans somebody can carry today, or how many minutes they have with the hose. The device
 * remembers it until the day is over, because a phone may close the app between two beds.
 */
import { useState } from 'react';
import type { ISODate, WateringMethod } from '@/domain/types';
import { localKey } from '@/env';

interface Choice {
  on: ISODate;
  /** Twenty cans are not twenty minutes. */
  method: WateringMethod;
  /** Null for as many as it takes. */
  units: number | null;
  /** What had been poured that day before they said so, in the same units. It does not count. */
  before: number;
}

export interface Carry {
  /** Undefined until somebody has said it, that day. */
  units: number | null | undefined;
  /** How many of them there still are. */
  left: number;
  choose: (units: number | null) => void;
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
  method: WateringMethod,
  /** Today so far, in cans or in minutes. */
  poured: number,
): Carry {
  const [choice, setChoice] = useState(kept);
  const isNow = choice?.on === on && choice.method === method;
  const units = isNow ? choice.units : undefined;
  const since = isNow ? Math.max(0, poured - choice.before) : 0;
  return {
    units,
    left: Math.max(0, (units ?? Number.POSITIVE_INFINITY) - since),
    choose: (units) => {
      const next = { on, method, units, before: poured };
      keep(next);
      setChoice(next);
    },
  };
}
