/** Tells the map how full each water butt is. Its record only has the level that the user last saw. */
import { useMemo } from 'react';
import type { MapSource } from '@/app/extensions';
import { useToday } from '@/app/shell';
import type { ISODate } from '@/domain/types';
import { type ButtLevel, fullnessWords } from '@/domain/water';
import { usePlotWater } from '@/services/water';

type StructureLook = NonNullable<ReturnType<MapSource['useLooks']>['structures']>[string];

/**
 * Days that the estimate does not reach have no level, such as months from now. Today always has
 * one, even without the weather that the other days are made from.
 */
export function buttLook(
  { levelL: nowL, series, capacityL }: Pick<ButtLevel, 'levelL' | 'series' | 'capacityL'>,
  date: ISODate,
  today: ISODate,
): StructureLook {
  const levelL = date === today ? nowL : series.find((d) => d.date === date)?.levelL;
  if (levelL === undefined) return { levelL: null };
  return { levelL, spoken: [fullnessWords({ levelL, capacityL }).toLowerCase()] };
}

export const useButtLooks: MapSource['useLooks'] = (_layout, date) => {
  const { butts } = usePlotWater();
  const today = useToday();
  return useMemo(
    () => ({
      structures: Object.fromEntries(
        [...butts].map(([id, level]) => [id, buttLook(level, date, today)]),
      ),
    }),
    [butts, date, today],
  );
};
