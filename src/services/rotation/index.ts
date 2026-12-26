/**
 * What the beds have had year by year, and what the rotation says about it. Worked out in one place,
 * so that the sheet of a bed and the Plan tab give the same advice.
 */
import { useMemo } from 'react';
import { problemById } from '@/data/problems';
import { useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import {
  bedHistory,
  checkPlanting,
  countsAs,
  groupsToWait,
  type RotationCheck,
  type RotationContext,
  type SoilDisease,
  seasonAfter,
  soilDiseases,
  yearRows,
} from '@/domain/rotation';
import type { Planting, RotationGroup } from '@/domain/types';
import { type Sorted, useKnown, usePlantings } from './plantings';

export { usePlantings } from './plantings';

export interface BedRotation {
  /** What the rotation rules read about the bed. */
  ctx: RotationContext;
  rows: ReturnType<typeof yearRows>;
  waiting: ReturnType<typeof groupsToWait>;
  /** Diseases that were logged and can still be in the soil. The strict part of the advice. */
  diseases: SoilDisease[];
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
  const diseases = soilDiseases(bedId, ctx).filter(
    ({ persistsUntilYear }) => persistsUntilYear > seasonAfter(today),
  );
  // As long as a disease keeps a family out, there is no need for the wish as well.
  const isKeptOut = (group: RotationGroup, before: number) =>
    diseases.some((d) => d.groups[group] === 'all' && d.avoidUntilYear >= before);
  return {
    ctx,
    diseases,
    rows: yearRows(bedHistory(bedId, ctx, season + 1), season),
    // What is only planned can still change, and is judged by itself.
    waiting: groupsToWait(bedHistory(bedId, { ...ctx, plantings: been }, season + 1), today).filter(
      ({ group, backIn }) => !isWelcome(group, backIn) && !isKeptOut(group, backIn),
    ),
    tooSoon,
  };
}

/** Every bed by its id. Undefined while loading. */
export function useRotations(): ReadonlyMap<string, BedRotation> | undefined {
  const known = useKnown();
  const plantings = usePlantings();
  const amendments = useRows('amendments');
  const problemLogs = useRows('problemLogs');
  return useMemo(() => {
    if (!known || !plantings || !amendments || !problemLogs) return undefined;
    const { catalogue, beds, harvests, frost, today } = known;
    const records = { beds, harvests, frost, today, amendments, problemLogs };
    const all = { ...records, crops: catalogue.crop, problems: problemById };
    const inBed = (list: readonly Planting[], id: string) => list.filter((p) => p.bedId === id);
    const { been, toCome } = plantings;
    return new Map(
      beds.map(({ id }) => {
        const own = { been: inBed(been, id), toCome: inBed(toCome, id) };
        return [id, rotationOf(id, own, all)];
      }),
    );
  }, [known, plantings, amendments, problemLogs]);
}

/** Undefined while loading, and for a bed that is gone. */
export const useRotation = (bedId: string): BedRotation | undefined => useRotations()?.get(bedId);
