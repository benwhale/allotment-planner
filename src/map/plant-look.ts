/** How one planting looks on the map: where its plants stand, and how large they are. */
import { stageToDraw } from '../art';
import { area, contains, localBedShape } from '../domain/geometry';
import type { Growth } from '../domain/schedule';
import { fitPlants, type Spacing, spacingOf } from '../domain/spacing';
import type { Bed, Crop, Planting, Shape } from '../domain/types';
import type { PlantLook, PlantSpot } from './types';

/** Plants that are still to come are drawn nearly grown, to show how much room they will need. */
export const toCome = ({ spreadCm }: Pick<Crop, 'spreadCm'>): Growth => ({
  stage: 3,
  progress: 0.8,
  sizeCm: spreadCm * 0.85,
});

type Placed = Pick<
  Planting,
  'id' | 'region' | 'layout' | 'spacing' | 'support' | 'rowDirectionDeg' | 'plantCount' | 'seed'
>;

/** One planting as the map draws it. Its plants stand at `spots`, or else as they would alone. */
export function lookOf(
  planting: Placed,
  crop: Crop,
  bed: Pick<Bed, 'id' | 'shape'>,
  { stage, sizeCm }: Growth,
  cropName: string,
  spots?: readonly PlantSpot[],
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
    positions: spots ?? positionsOf(planting, crop, ground),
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

/** Remembers where plants stand, because that is the same while the seasons are scrubbed through. */
export function keeping<T>(most: number): (question: unknown, answer: () => T) => T {
  const known = new Map<string, T>();
  return (question, answer) => {
    const key = JSON.stringify(question);
    const before = known.get(key);
    if (before) return before;
    const found = answer();
    if (known.size >= most) known.delete(known.keys().next().value as string);
    known.set(key, found);
    return found;
  };
}
const keepAlone = keeping<readonly PlantSpot[]>(1000);

/** Where each plant stands in a planting that has its ground to itself. */
function positionsOf(planting: Placed, crop: Crop, ground: Shape): readonly PlantSpot[] {
  const { layout, rowDirectionDeg, plantCount, seed } = planting;
  const spacing = spacingOf(crop, planting);
  // Only what is scattered goes by the seed, so beds that are set out alike share one answer.
  const shuffle = layout === 'broadcast' && seed;
  return keepAlone([ground, spacing, layout, rowDirectionDeg, plantCount, shuffle], () =>
    layout === 'broadcast'
      ? scattered(ground, crop.spreadCm, seed)
      : fitPlants(ground, spacing, layout, { rowDirectionDeg, plantCount }).positions,
  );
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
