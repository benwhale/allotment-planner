import { useMemo } from 'react';
import { useRowsWhere } from '@/db';
import { yearOf } from '@/domain/dates';
import {
  bedHistory,
  checkPlanting,
  countsAs,
  type RotationCheck,
  type RotationContext,
} from '@/domain/rotation';
import type { Planting, RotationGroup } from '@/domain/types';
import { type Sorted, useKnown, usePlantings } from '../plantings';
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
  known: Omit<RotationContext, 'plantings'>,
): BedRotation {
  const { crops, today } = known;
  const season = yearOf(today);
  const ctx = { ...known, plantings: [...been, ...toCome] };
  const tooSoon = toCome.flatMap((planting) => {
    const check = checkPlanting(planting, ctx);
    return check && check.level !== 'ok' ? { planting, ...check } : [];
  });
  // The next of several sowings is welcome, though its family cannot come back for years after that.
  const welcome = toCome.filter((planting) => !tooSoon.some((t) => t.planting === planting));
  const isWelcome = (group: RotationGroup, before: number) =>
    welcome.some(({ cropId, seasonYear }) => {
      const crop = crops(cropId);
      return crop !== undefined && countsAs(crop) === group && seasonYear < before;
    });
  return {
    ctx,
    rows: yearRows(bedHistory(bedId, ctx, season + 1), season),
    // What is only planned can still change, and is judged by itself.
    waiting: groupsToWait(bedHistory(bedId, { ...ctx, plantings: been }, season + 1), today).filter(
      ({ group, backIn }) => !isWelcome(group, backIn),
    ),
    tooSoon,
  };
}

export function useRotation(bedId: string): BedRotation | undefined {
  const known = useKnown();
  const plantings = usePlantings(bedId);
  const amendments = useRowsWhere('amendments', 'bedId', bedId);
  return useMemo(() => {
    if (!known || !plantings || !amendments) return undefined;
    const { catalogue, beds, harvests, frost, today } = known;
    const crops = catalogue.crop;
    return rotationOf(bedId, plantings, { crops, amendments, beds, harvests, frost, today });
  }, [bedId, known, plantings, amendments]);
}
