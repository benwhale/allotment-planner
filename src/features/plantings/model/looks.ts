/** What the map draws of the plantings on a day. */
import { apart } from '@/domain/rotation';
import { growthOn, withVariety } from '@/domain/schedule';
import { bySoonest, fitMix, isPlaced, memberOf, startOf } from '@/domain/sharing';
import { growTogether, spacingOf } from '@/domain/spacing';
import type { Bed, ISODate } from '@/domain/types';
import { keeping, lookOf, toCome } from '@/map';
import type { PlantLook, PlantSpot } from '@/map/types';
import type { Grown } from './grown';
import { lowFirst, mixesIn } from './mix';
import { cropLabel, monthName } from './words';

/** Every planting that is in its bed on a day, and on ground that is bare, what is to come. */
export function looksOn(
  all: readonly Grown[],
  beds: readonly Pick<Bed, 'id' | 'shape'>[],
  date: ISODate,
): PlantLook[] {
  return beds.flatMap((bed) => {
    const mixes = mixesIn(all.filter((g) => g.row.bedId === bed.id));
    const spots = new Map(mixes.flatMap((mix) => spotsAmong(mix, bed)));
    const here = mixes.flatMap(lowFirst);
    const growth = new Map(here.map((g) => [g, growthOn(g.planting, date, g.ctx)]));
    const shown = here.filter((g) => growth.get(g));
    for (const grown of here.filter((g) => startOf(g) > date).sort(bySoonest)) {
      const isBare = shown.every(
        ({ row }) => apart(row.region, grown.row.region) || growTogether(row, grown.row),
      );
      if (isBare) shown.push(grown);
    }
    return here
      .filter((g) => shown.includes(g))
      .map((grown) => {
        const { row, crop, variety } = grown;
        const isThere = growth.get(grown);
        const label = cropLabel(crop);
        const look = lookOf(
          row,
          withVariety(crop, variety),
          bed,
          isThere ?? toCome(crop),
          isThere ? label : `${label} in ${monthName(startOf(grown))}`,
          spots.get(row.id),
        );
        return isThere ? look : { ...look, planned: true };
      });
  });
}

const keepMix = keeping<[id: string, spots: readonly PlantSpot[]][]>(100);

/** Where the plants of crops that grow among each other stand, but for what is scattered. */
function spotsAmong(
  mix: readonly Grown[],
  bed: Pick<Bed, 'shape'>,
): [id: string, spots: readonly PlantSpot[]][] {
  const members = mix.filter(isPlaced).map((grown) => memberOf(grown, bed));
  if (members.length < 2) return [];
  const question = members.map(({ planting, crop, ...where }) => {
    const { id, hostId, layout, rowDirectionDeg, plantCount, createdAt } = planting;
    const { glyph, height, spreadCm } = crop;
    const build = [crop.id, glyph, height.cm, spreadCm, spacingOf(crop, planting)];
    return [id, hostId, layout, rowDirectionDeg, plantCount, createdAt, build, where];
  });
  return keepMix(question, () =>
    [...fitMix(members)].flatMap(([id, { pattern, positions }]) =>
      pattern === 'scatter' ? [] : [[id, positions]],
    ),
  );
}
