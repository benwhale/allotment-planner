/** What the layer "Sun" shows: the hours of a whole day, or the shadows at one time of it. */
import { create } from 'zustand';
import { monthOf } from '@/domain/dates';
import { MIDSUMMER } from '@/domain/influences';
import type { ISODate } from '@/domain/types';
import { useMapStore } from '@/map';

interface SunChoice {
  /** From 1 to 12. */
  month: number;
  /** By the clock at the plot. Null is the whole day. */
  hour: number | null;
}

const useChoice = create<SunChoice>(() => ({ month: MIDSUMMER, hour: null }));

export const chooseSun = (next: Partial<SunChoice>) => useChoice.setState(next);

/** The month is that of the date on the map, once one is picked there. */
export function useSunChoice(): SunChoice & { isMonthOfMap: boolean } {
  const date = useMapStore((s) => s.date);
  const { month, hour } = useChoice();
  return { month: date ? monthOf(date) : month, hour, isMonthOfMap: date !== null };
}

/** The sun stands the same in any year. */
export const midMonth = (month: number): ISODate => `2026-${String(month).padStart(2, '0')}-15`;
