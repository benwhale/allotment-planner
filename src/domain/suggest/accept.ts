/** What a draft becomes once its owner says "Use this plan": plantings, in their beds. */
import { yearOf } from '../dates';
import { setOut } from '../grow-list/plots';
import { seasonYearOf } from '../schedule';
import { packetAfter, varietyOn } from '../seeds';
import { usualLayout } from '../spacing';
import type { New, Planting } from '../types';
import type { Placement } from './draft';
import { packetTo } from './from-box';

/** Without what only the database can give it: the look of its plants, and the link of a series. */
export type NewPlanting = Omit<New<Planting>, 'seed' | 'successionGroupId' | 'successionIndex'>;

/** The same as if they were in the plan already. Their ids are only for telling them apart. */
export const rowsOf = (placement: Placement): Planting[] =>
  plantingsOf(placement).map((fields, i) => ({
    ...fields,
    ...{ id: `${placement.item.id}:${i}`, seed: 1 },
    ...{ createdAt: 0, updatedAt: 0, deletedAt: null, rev: 0 },
  }));

/** The plantings that a crop of the draft becomes, one for each sowing, the first of them first. */
export function plantingsOf(placement: Placement): NewPlanting[] {
  const { item, crop, bed, method, sowings, packet } = placement;
  const fromBox = packetTo(placement, method);
  const isNamed = item.varietyId !== undefined || item.varietyName !== undefined;
  const names = !isNamed && fromBox && packet ? varietyOn(packet) : item;
  return sowings.map(({ plan, pinned, actual, region, fit }) => {
    return {
      plotId: bed.plotId,
      bedId: bed.id,
      cropId: crop.id,
      varietyId: names?.varietyId,
      varietyName: names?.varietyName,
      seedPacketId: packetAfter(crop, item, method.id) ?? fromBox?.id,
      growItemId: item.id,
      methodId: method.id,
      layout: usualLayout(crop),
      plan,
      pinned: pinned.length > 0 ? [...pinned] : undefined,
      actual,
      region,
      seasonYear: seasonYearOf(plan) ?? yearOf(placement.from),
      ...setOut(fit),
    };
  });
}
