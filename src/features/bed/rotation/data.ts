import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import { useCatalogue, useRowsWhere } from '@/db';
import { yearOf } from '@/domain/dates';
import {
  bedHistory,
  checkPlanting,
  type RotationCheck,
  type RotationContext,
} from '@/domain/rotation';
import type { ISODate, Planting } from '@/domain/types';
import { type Sorted, usePlantings } from '../plantings';
import { groupsToWait, yearRows } from './years';

export interface BedRotation {
  /** What the rotation rules read about the bed. */
  ctx: RotationContext;
  rows: ReturnType<typeof yearRows>;
  waiting: ReturnType<typeof groupsToWait>;
  /** What is still to go in, and comes before its family should be back. */
  tooSoon: (RotationCheck & { planting: Planting })[];
}

export function rotationOf(
  bedId: string,
  { been, toCome }: Sorted,
  { crops, amendments = [] }: Omit<RotationContext, 'plantings'>,
  today: ISODate,
): BedRotation {
  const season = yearOf(today);
  const ctx = { plantings: [...been, ...toCome], crops, amendments };
  return {
    ctx,
    rows: yearRows(bedHistory(bedId, ctx, season + 1), season),
    // What is only planned can still change, and is judged by itself below.
    waiting: groupsToWait(bedHistory(bedId, { ...ctx, plantings: been }, season + 1), today),
    tooSoon: toCome.flatMap((planting) => {
      const check = checkPlanting(planting, ctx);
      return check && check.level !== 'ok' ? { planting, ...check } : [];
    }),
  };
}

export function useRotation(bedId: string): BedRotation | undefined {
  const today = useToday();
  const crops = useCatalogue()?.crop;
  const plantings = usePlantings(bedId);
  const amendments = useRowsWhere('amendments', 'bedId', bedId);
  return useMemo(
    () =>
      crops &&
      plantings &&
      amendments &&
      rotationOf(bedId, plantings, { crops, amendments }, today),
    [bedId, crops, plantings, amendments, today],
  );
}
