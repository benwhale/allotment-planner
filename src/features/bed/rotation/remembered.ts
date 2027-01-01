/**
 * What grew in a bed before the app was there to be told. It is kept as a planting with nothing but
 * its year and the day it was gone, so that the rotation counts it like any other.
 */
import type { NewRecord } from '@/db';
import { yearOf } from '@/domain/dates';
import { countsAs, type HistoryCrop, rotationGroups, seasonEnd } from '@/domain/rotation';
import type { Bed, Crop, ISODate, Planting, RotationGroup } from '@/domain/types';

const SEASONS = 4;

/** The latest growing seasons that are over, newest first. */
export function pastSeasons(today: ISODate): number[] {
  const year = yearOf(today);
  const latest = seasonEnd(year) <= today ? year : year - 1;
  return Array.from({ length: SEASONS }, (_, i) => latest - i);
}

export function rememberedCrop(
  bed: Pick<Bed, 'id' | 'plotId'>,
  crop: Pick<Crop, 'id' | 'methods'>,
  season: number,
): NewRecord<'plantings'> {
  const [method] = crop.methods;
  if (!method) throw new Error(`No way of growing ${crop.id}`);
  return {
    plotId: bed.plotId,
    bedId: bed.id,
    cropId: crop.id,
    methodId: method.id,
    layout: 'block',
    seasonYear: season,
    plan: {},
    actual: { clear: seasonEnd(season) },
    seed: Math.floor(Math.random() * 2 ** 31),
  };
}

/** Nothing is known of it but its year, so taking it back loses nothing. */
export const isRemembered = ({ plan, actual }: Pick<Planting, 'plan' | 'actual'>): boolean =>
  Object.keys(plan).length === 0 && Object.keys(actual).join() === 'clear';

/**
 * What a season of a bed's history has, in two parts: what was only remembered, by crop with its
 * planting, which can be taken back here, and everything else, which has a story of its own.
 */
export function toldApart(
  grew: readonly HistoryCrop[],
  plantings: readonly Planting[],
  season: number,
): { remembered: Map<string, string>; others: HistoryCrop[] } {
  const own = plantings.filter((p) => p.seasonYear === season && isRemembered(p));
  const ids = new Set(own.map((p) => p.id));
  return {
    remembered: new Map(own.map((p) => [p.cropId, p.id])),
    others: grew.filter(({ plantingId }) => !plantingId || !ids.has(plantingId)),
  };
}

/** The crops that take part in a rotation, by family. Perennials stay where they are. */
export function cropsByGroup(crops: readonly Crop[]): { group: RotationGroup; crops: Crop[] }[] {
  const annual = crops
    .filter((crop) => crop.lifecycle !== 'perennial')
    .sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
  return (Object.keys(rotationGroups) as RotationGroup[])
    .map((group) => ({ group, crops: annual.filter((crop) => countsAs(crop) === group) }))
    .filter((g) => g.crops.length > 0);
}
