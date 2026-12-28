/** What the picture of a draft shows on a day: the crops that are in the ground by then. */
import { type Bounds, bounds, boundsOfPoints } from '@/domain/geometry';
import { frostUnderCover, growthOn, withHarvests, withVariety } from '@/domain/schedule';
import { type Draft, type DraftInput, plantingsOf, regionOf } from '@/domain/suggest';
import type { Bed, Crop, ISODate, Plot, Shape } from '@/domain/types';
import { lookOf } from '@/map';
import type { PlantLook } from '@/map/types';

export interface Seen {
  id: string;
  bedId: Bed['id'];
  crop: Crop;
  /** Undefined for all of the bed. */
  region: Shape | undefined;
  isDrafted: boolean;
  flag: 'avoid' | 'caution' | undefined;
  /** One for each of its sowings that is there. */
  looks: PlantLook[];
}

export function seenOn(
  { beds }: Pick<Draft, 'beds'>,
  { records, frost: open, today }: Pick<DraftInput, 'records' | 'frost' | 'today'>,
  date: ISODate,
): Seen[] {
  return beds.flatMap(({ bed, placements, standing }): Seen[] => {
    const frost = frostUnderCover(open, bed.cover);
    const there = standing.flatMap(({ plantingId, crop }) => {
      const row = records.plantings.find(({ id }) => id === plantingId);
      if (!row) return [];
      const variety = records.variety(crop.id, row.varietyId);
      const ctx = { crop, variety, frost, today };
      const growth = growthOn(withHarvests(row, records.harvests), date, ctx);
      if (!growth) return [];
      const look = lookOf(row, withVariety(crop, variety), bed, growth, crop.name);
      const about = { id: row.id, bedId: bed.id, crop, region: row.region };
      return { ...about, isDrafted: false, flag: undefined, looks: [look] };
    });
    const drafted = placements.flatMap((placement) => {
      const { item, crop, variety, place, cons, among, sowings } = placement;
      const ctx = { crop, variety, frost, today };
      const looks = plantingsOf(placement).flatMap((row, i) => {
        const growth = growthOn(row, date, ctx);
        if (!growth) return [];
        const planting = { ...row, id: `${item.id}:${i}`, seed: numberFor(item.id) + i };
        const fit = among ? sowings[i]?.fit : undefined;
        const look = lookOf(planting, withVariety(crop, variety), bed, growth, crop.name, fit);
        return { ...look, planned: true };
      });
      if (looks.length === 0) return [];
      const about = { id: item.id, bedId: bed.id, crop, region: regionOf(bed, place) };
      return { ...about, isDrafted: true, flag: cons[0]?.level, looks };
    });
    return [...there, ...drafted];
  });
}

/** Plants that are scattered lie the same way each time. */
const numberFor = (id: string): number =>
  [...id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 100_000, 7);

const MARGIN_CM = 40;

/** The part of the plot with the beds that are drafted for. */
export function aroundBeds(
  { beds }: Pick<Draft, 'beds'>,
  { widthCm, heightCm }: Pick<Plot, 'widthCm' | 'heightCm'>,
): Bounds {
  const { x, y, w, h } = boundsOfPoints(
    beds.flatMap(({ bed }) => {
      const box = bounds(bed.shape);
      return [box, { x: box.x + box.w, y: box.y + box.h }];
    }),
  );
  const [left, top] = [Math.max(0, x - MARGIN_CM), Math.max(0, y - MARGIN_CM)];
  const [right, bottom] = [
    Math.min(widthCm, x + w + MARGIN_CM),
    Math.min(heightCm, y + h + MARGIN_CM),
  ];
  return { x: left, y: top, w: right - left, h: bottom - top };
}
