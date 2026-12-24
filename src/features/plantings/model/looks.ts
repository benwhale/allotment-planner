/** What the map draws of the plantings on a day. */
import { stageToDraw } from '@/art';
import { area, contains, localBedShape } from '@/domain/geometry';
import { apart } from '@/domain/rotation';
import { type Growth, growthOn, withVariety } from '@/domain/schedule';
import { type FitOptions, fitPlants, type Spacing, spacingOf } from '@/domain/spacing';
import type { Bed, Crop, ISODate, Planting, Shape } from '@/domain/types';
import type { PlantLook, PlantSpot } from '@/map/types';
import type { Grown } from './grown';
import { cropLabel, monthName } from './words';

/** Plants that are still to come are drawn nearly grown, to show how much room they will need. */
export const toCome = ({ spreadCm }: Pick<Crop, 'spreadCm'>): Growth => ({
  stage: 3,
  progress: 0.8,
  sizeCm: spreadCm * 0.85,
});

/** Every planting that is in its bed on a day, and on ground that is bare, what is to come. */
export function looksOn(
  all: readonly Grown[],
  beds: readonly Pick<Bed, 'id' | 'shape'>[],
  date: ISODate,
): PlantLook[] {
  return beds.flatMap((bed) => {
    const here = all.filter((g) => g.row.bedId === bed.id);
    const looks: PlantLook[] = [];
    const taken: Pick<Planting, 'region'>[] = [];
    for (const { row, planting, ctx, ...grown } of here) {
      const growth = growthOn(planting, date, ctx);
      if (!growth) continue;
      taken.push(row);
      const crop = withVariety(grown.crop, grown.variety);
      looks.push(lookOf(row, crop, bed, growth, cropLabel(crop)));
    }
    const coming = here
      .flatMap((grown) => (grown.ground?.from ? [{ grown, from: grown.ground.from }] : []))
      .filter(({ from }) => from > date)
      .sort((a, b) => a.from.localeCompare(b.from));
    for (const { grown, from } of coming) {
      const { row } = grown;
      if (!taken.every((t) => apart(t.region, row.region))) continue;
      taken.push(row);
      const crop = withVariety(grown.crop, grown.variety);
      const label = `${cropLabel(crop)} in ${monthName(from)}`;
      looks.push({ ...lookOf(row, crop, bed, toCome(crop), label), planned: true });
    }
    return looks;
  });
}

type Placed = Pick<
  Planting,
  'id' | 'region' | 'layout' | 'spacing' | 'rowDirectionDeg' | 'plantCount' | 'seed'
>;

/** One planting as the map draws it. */
export function lookOf(
  planting: Placed,
  crop: Crop,
  bed: Pick<Bed, 'id' | 'shape'>,
  { stage, sizeCm }: Growth,
  cropName: string,
): PlantLook {
  const { region } = planting;
  const ground = region ?? localBedShape(bed.shape);
  // A perennial fills out over the years, and each year's plant is grown for its age.
  const grownCm = crop.perennial ? sizeCm : crop.spreadCm;
  return {
    plantingId: planting.id,
    bedId: bed.id,
    ...(region && { region }),
    cropName,
    glyph: crop.glyph,
    colour: crop.colour,
    positions: positionsOf(planting, crop, ground),
    plantCm: tenth(sizeCm),
    // Patches that are set further apart than usual are wider too, so that they still meet.
    spreadCm: tenth(
      planting.layout === 'broadcast'
        ? Math.max(grownCm, scatterCm(ground, crop.spreadCm) / PATCH_SHARE)
        : grownCm,
    ),
    stage: stageToDraw(crop, stage),
    seed: planting.seed,
  };
}

const tenth = (cm: number) => Math.round(cm * 10) / 10;

const KEEP = 1000;
const known = new Map<string, readonly PlantSpot[]>();

/** Where each plant stands. Kept, because it stays the same while the seasons are scrubbed through. */
function positionsOf(planting: Placed, crop: Crop, ground: Shape): readonly PlantSpot[] {
  const { layout, rowDirectionDeg, plantCount, seed } = planting;
  const spacing = spacingOf(crop, planting);
  // Only what is scattered goes by the seed, so beds that are set out alike share one answer.
  const shuffle = layout === 'broadcast' && seed;
  const key = JSON.stringify([ground, spacing, layout, rowDirectionDeg, plantCount, shuffle]);
  const before = known.get(key);
  if (before) return before;
  const options: FitOptions = {
    ...(rowDirectionDeg !== undefined && { rowDirectionDeg }),
    ...(plantCount !== undefined && { plantCount }),
  };
  const positions =
    layout === 'broadcast'
      ? scattered(ground, crop.spreadCm, seed)
      : fitPlants(ground, spacing, layout, options).positions;
  if (known.size >= KEEP) known.delete(known.keys().next().value as string);
  known.set(key, positions);
  return positions;
}

/** Enough of a scattered crop to look like one, without drawing every seedling. */
const MOST_SCATTERED = 240;
/** Patches this much of their width apart join into one even cover. */
const PATCH_SHARE = 0.7;

const scatterCm = (ground: Shape, spreadCm: number): number =>
  Math.max(spreadCm * PATCH_SHARE, Math.sqrt(area(ground) / MOST_SCATTERED));

function scattered(ground: Shape, spreadCm: number, seed: number): PlantSpot[] {
  const apartCm = scatterCm(ground, spreadCm);
  const spacing: Spacing = { inRowCm: apartCm, betweenRowCm: apartCm };
  return fitPlants(ground, spacing, 'block').positions.map(({ x, y }, n) => {
    const turn = random(seed, n * 2) * 2 * Math.PI;
    const reach = random(seed, n * 2 + 1) * apartCm * 0.45;
    const p = { x: x + Math.cos(turn) * reach, y: y + Math.sin(turn) * reach };
    return contains(ground, p) ? p : { x, y };
  });
}

/** A number from 0 to 1 that is always the same for the nth plant of a planting. */
function random(seed: number, n: number): number {
  const h = Math.imul((seed + 1) ^ Math.imul(n + 1, 0x9e3779b1), 0x85ebca6b);
  return ((h ^ (h >>> 15)) >>> 0) / 0x1_0000_0000;
}
