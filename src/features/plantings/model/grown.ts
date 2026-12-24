/** Plantings joined with everything that the screens say about them. */
import type { Catalogue } from '@/data/crops';
import { localBedShape } from '@/domain/geometry';
import {
  cropNoun,
  type Expectation,
  expectationOf,
  frostUnderCover,
  type GroundPeriod,
  groundPeriod,
  isInBed,
  type ScheduleContext,
  statusOf,
  withHarvests,
  withVariety,
} from '@/domain/schedule';
import { type Fit, fitPlants, spacingOf } from '@/domain/spacing';
import type {
  Bed,
  Crop,
  FrostDates,
  Harvest,
  ISODate,
  Planting,
  PlantingStatus,
  Variety,
} from '@/domain/types';
import type { Place } from './propose';

export interface Grown {
  /** As stored: the one to change. */
  row: Planting;
  /** The same with its harvest log folded in: the one to ask about. */
  planting: Planting;
  crop: Crop;
  variety: Variety | undefined;
  ctx: ScheduleContext & { frost: FrostDates };
  expectation: Expectation;
  status: PlantingStatus;
  ground: GroundPeriod | null;
}

export interface Growing {
  catalogue: Pick<Catalogue, 'crop' | 'variety'>;
  beds: readonly Pick<Bed, 'id' | 'cover'>[];
  harvests: readonly Harvest[];
  /** The plot's own, before any cover. */
  frost: FrostDates;
  today: ISODate;
}

/** Null when the library no longer has the crop. */
export function grownFrom(row: Planting, growing: Growing): Grown | null {
  const { catalogue, beds, harvests, frost, today } = growing;
  const crop = catalogue.crop(row.cropId);
  if (!crop) return null;
  const variety = catalogue.variety(row.cropId, row.varietyId);
  const cover = beds.find((b) => b.id === row.bedId)?.cover ?? 'open';
  const ctx = { crop, variety, frost: frostUnderCover(frost, cover), today };
  const planting = withHarvests(row, harvests);
  return {
    row,
    planting,
    crop,
    variety,
    ctx,
    expectation: expectationOf(planting, ctx),
    status: statusOf(planting, today, crop, variety),
    ground: groundPeriod(planting, ctx),
  };
}

/** What a planting was last worked out from. */
interface Known {
  basis: readonly unknown[];
  grown: Grown | null;
}

/**
 * Joins all the plantings. One that has not changed since the last time is handed back as it was:
 * several parts of a screen ask, each with rows of its own, and the years add up.
 */
export function createJoin(): (rows: readonly Planting[], growing: Growing) => Grown[] {
  let known = new Map<string, Known>();
  return (rows, growing) => {
    const { catalogue, beds, harvests, today } = growing;
    const frost = JSON.stringify(growing.frost);
    const covers = new Map(beds.map((b) => [b.id, b.cover]));
    const picked = new Map<string, string>();
    for (const { id, rev, plantingId = '' } of harvests) {
      picked.set(plantingId, `${picked.get(plantingId) ?? ''} ${id}:${rev}`);
    }
    const next = new Map<string, Known>();
    for (const row of rows) {
      const basis = [
        row.rev,
        row.updatedAt,
        catalogue.crop(row.cropId),
        catalogue.variety(row.cropId, row.varietyId),
        covers.get(row.bedId ?? ''),
        picked.get(row.id),
        frost,
        today,
      ];
      const before = known.get(row.id);
      const isKnown = before?.basis.every((part, i) => part === basis[i]);
      next.set(row.id, before && isKnown ? before : { basis, grown: grownFrom(row, growing) });
    }
    known = next;
    return [...next.values()].flatMap(({ grown }) => grown ?? []);
  };
}

export type Phase = 'now' | 'next' | 'past';

/** Whether it is in its bed, on its way there, or over. */
export function phaseOf({ status, expectation }: Pick<Grown, 'status' | 'expectation'>): Phase {
  if (status === 'cleared' || status === 'failed' || expectation.lapsed) return 'past';
  return isInBed(expectation) ? 'now' : 'next';
}

const startOf = ({ ground, row }: Grown): string => ground?.from ?? row.actual.clear ?? '';

/** What is in a bed now, then what comes next, soonest first; and what is over, latest first. */
export function byPhase(all: readonly Grown[]): Record<Phase, Grown[]> {
  const phases: Record<Phase, Grown[]> = { now: [], next: [], past: [] };
  for (const g of all) phases[phaseOf(g)].push(g);
  const soonest = (a: Grown, b: Grown) =>
    startOf(a).localeCompare(startOf(b)) || a.row.createdAt - b.row.createdAt;
  return {
    now: phases.now.sort(soonest),
    next: phases.next.sort(soonest),
    past: phases.past.sort((a, b) => soonest(b, a)),
  };
}

/** A bed with what is in it and what is on its way, for whoever wants to plant something there. */
export function placeIn(
  bed: Pick<Bed, 'id' | 'shape' | 'cover'>,
  all: readonly Grown[],
  { frost, today }: Pick<Growing, 'frost' | 'today'>,
): Place {
  const neighbours = all.flatMap((g) => {
    if (g.row.bedId !== bed.id || !g.ground || phaseOf(g) === 'past') return [];
    return [{ id: g.row.id, region: g.row.region, noun: cropNoun(g.crop), ...g.ground }];
  });
  return { bed, neighbours, frost: frostUnderCover(frost, bed.cover), today };
}

/** How a planting is set out in its bed. */
export function fitOf({ row, crop, variety }: Grown, bed: Pick<Bed, 'shape'>): Fit {
  const { layout, region, rowDirectionDeg, plantCount } = row;
  const spacing = spacingOf(withVariety(crop, variety), row);
  const options = {
    ...(rowDirectionDeg !== undefined && { rowDirectionDeg }),
    ...(plantCount !== undefined && { plantCount }),
  };
  return fitPlants(region ?? localBedShape(bed.shape), spacing, layout, options);
}

/** A planting among its repeat sowings. */
export interface Series {
  /** All of them, itself included, in the order they are sown. */
  all: readonly Grown[];
  /** Which one it is, counted from 1. */
  nth: number;
}

/** Null for a planting that stands on its own, which one that lost all the others does too. */
export function seriesOf({ row }: Grown, all: readonly Grown[]): Series | null {
  const { successionGroupId: group } = row;
  const series = all
    .filter((g) => group && g.row.successionGroupId === group)
    .sort((a, b) => (a.row.successionIndex ?? 0) - (b.row.successionIndex ?? 0));
  if (series.length < 2) return null;
  return { all: series, nth: series.findIndex((g) => g.row.id === row.id) + 1 };
}

/** What a crop is called with its variety, as on a plant label: Leek ‘Musselburgh’. */
export function titleOf(crop: Pick<Crop, 'name'>, varietyName: string | undefined): string {
  return varietyName ? `${crop.name} ‘${varietyName}’` : crop.name;
}

export const nameOf = ({ crop, variety, row }: Pick<Grown, 'crop' | 'variety' | 'row'>): string =>
  titleOf(crop, variety?.name ?? row.varietyName);
