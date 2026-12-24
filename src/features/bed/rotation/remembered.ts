/**
 * What grew in a bed before the app was there to be told. It is kept as a planting with nothing but
 * its year and the day it was gone, so that the rotation counts it like any other.
 */
import type { NewRecord } from '@/db';
import { monthOf, yearOf } from '@/domain/dates';
import { countsAs, rotationGroups, seasonEnd } from '@/domain/rotation';
import type { Bed, Crop, ISODate, Planting, RotationGroup } from '@/domain/types';

const SEASONS = 4;

/** The latest growing seasons that are over, newest first. From October on, this year's is. */
export function pastSeasons(today: ISODate): number[] {
  const latest = yearOf(today) - (monthOf(today) >= 10 ? 0 : 1);
  return Array.from({ length: SEASONS }, (_, i) => latest - i);
}

const endOf = (season: number, today: ISODate): ISODate =>
  [seasonEnd(season), today].sort()[0] as ISODate;

export function rememberedCrop(
  bed: Pick<Bed, 'id' | 'plotId'>,
  crop: Pick<Crop, 'id' | 'methods'>,
  season: number,
  today: ISODate,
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
    actual: { clear: endOf(season, today) },
    seed: Math.floor(Math.random() * 2 ** 31),
  };
}

/** Nothing is known of it but its year, so taking it back loses nothing. */
export const isRemembered = ({ plan, actual }: Pick<Planting, 'plan' | 'actual'>): boolean =>
  Object.keys(plan).length === 0 && Object.keys(actual).join() === 'clear';

/** The crops that take part in a rotation, by family. Perennials stay where they are. */
export function cropsByGroup(crops: readonly Crop[]): { group: RotationGroup; crops: Crop[] }[] {
  const annual = crops
    .filter((crop) => crop.lifecycle !== 'perennial')
    .sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
  return (Object.keys(rotationGroups) as RotationGroup[])
    .map((group) => ({ group, crops: annual.filter((crop) => countsAs(crop) === group) }))
    .filter((g) => g.crops.length > 0);
}
