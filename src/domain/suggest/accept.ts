/** What a draft becomes once its owner says "Use this plan": plantings, in their beds. */
import { yearOf } from '../dates';
import { seasonYearOf } from '../schedule';
import { packetAfter } from '../seeds';
import { usualLayout } from '../spacing';
import type { New, Planting } from '../types';
import type { Placement } from './draft';

/** Without what only the database can give it: the look of its plants, and the link of a series. */
export type NewPlanting = Omit<New<Planting>, 'seed' | 'successionGroupId' | 'successionIndex'>;

/** The plantings that a crop of the draft becomes, one for each sowing, the first of them first. */
export function plantingsOf(placement: Placement): NewPlanting[] {
  const { item, crop, bed, method, sowings } = placement;
  return sowings.map(({ plan, pinned, actual, region, fit }) => {
    const isScattered = fit.pattern === 'scatter';
    return {
      plotId: bed.plotId,
      bedId: bed.id,
      cropId: crop.id,
      varietyId: item.varietyId,
      varietyName: item.varietyName,
      seedPacketId: packetAfter(crop, item, method.id),
      growItemId: item.id,
      methodId: method.id,
      layout: usualLayout(crop),
      plan,
      pinned: pinned.length > 0 ? [...pinned] : undefined,
      actual,
      region,
      seasonYear: seasonYearOf(plan) ?? yearOf(placement.from),
      plantCount: isScattered ? undefined : fit.count,
      rowDirectionDeg: isScattered ? undefined : fit.rowDirectionDeg,
    };
  });
}
