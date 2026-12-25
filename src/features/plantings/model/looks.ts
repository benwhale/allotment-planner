/** What the map draws of the plantings on a day. */
import { addDays } from '@/domain/dates';
import { apart } from '@/domain/rotation';
import { growthOn, withVariety } from '@/domain/schedule';
import { bySoonest, fitMix, isPlaced, memberOf, startOf } from '@/domain/sharing';
import { type Fit, growTogether, spacingOf } from '@/domain/spacing';
import type { Bed, ISODate } from '@/domain/types';
import { type HeldLook, keeping, lookOf, toCome } from '@/map';
import type { Grown } from './grown';
import { lowFirst, mixesIn } from './mix';
import { cropLabel, monthName } from './words';

/** Later than this it is not what comes next, and the name of its month would be of another year. */
const NEXT_DAYS = 365;

/** Every planting that is in its bed on a day, and on ground that is bare, what is to come. */
export function looksOn(
  all: readonly Grown[],
  beds: readonly Pick<Bed, 'id' | 'shape'>[],
  date: ISODate,
): HeldLook[] {
  const last = addDays(date, NEXT_DAYS);
  const isNext = (g: Grown) => startOf(g) > date && startOf(g) <= last;
  return beds.flatMap((bed) => {
    const mixes = mixesIn(all.filter((g) => g.row.bedId === bed.id));
    const fits = new Map(mixes.flatMap((mix) => fitsAmong(mix, bed)));
    const here = mixes.flatMap(lowFirst);
    const growth = new Map(here.map((g) => [g, growthOn(g.planting, date, g.ctx)]));
    const shown = here.filter((g) => growth.get(g));
    for (const grown of here.filter(isNext).sort(bySoonest)) {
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
          fits.get(row.id),
        );
        return isThere ? look : { ...look, planned: true };
      });
  });
}

const keepMix = keeping<[id: string, fit: Fit][]>(100);

/** How crops that grow among each other stand, but for what is scattered. */
function fitsAmong(mix: readonly Grown[], bed: Pick<Bed, 'shape'>): [id: string, fit: Fit][] {
  const members = mix.filter(isPlaced).map((grown) => memberOf(grown, bed));
  if (members.length < 2) return [];
  const question = members.map(({ planting, crop, ...where }) => {
    const { id, hostId, layout, rowDirectionDeg, plantCount, createdAt } = planting;
    const { glyph, height, spreadCm } = crop;
    const build = [crop.id, glyph, height.cm, spreadCm, spacingOf(crop, planting)];
    return [id, hostId, layout, rowDirectionDeg, plantCount, createdAt, build, where];
  });
  return keepMix(question, () =>
    [...fitMix(members)].flatMap(([id, fit]) => (fit.pattern === 'scatter' ? [] : [[id, fit]])),
  );
}
