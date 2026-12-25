/** How one planting looks on the map: where its plants stand, and how large they are. */
import { type SupportKind, stageToDraw } from '../art';
import { area, contains, localBedShape } from '../domain/geometry';
import type { Growth } from '../domain/schedule';
import {
  type Fit,
  fitPlants,
  type Spacing,
  type SupportPiece,
  spacingOf,
  supportOf,
  supportPieces,
} from '../domain/spacing';
import type { Bed, Crop, Planting, Shape, Support } from '../domain/types';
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

/** With what holds it up. */
export interface HeldLook extends PlantLook {
  held?: Held;
}
export interface Held {
  kind: SupportKind;
  /** Bed-local. The same list again while it is unchanged. */
  pieces: readonly SupportPiece[];
}

/** One planting as the map draws it. Its plants stand as `fit` has them, or else as they would alone. */
export function lookOf(
  planting: Placed,
  crop: Crop,
  bed: Pick<Bed, 'id' | 'shape'>,
  { stage, sizeCm }: Growth,
  cropName: string,
  fit?: Fit,
): HeldLook {
  const { region } = planting;
  const ground = region ?? localBedShape(bed.shape);
  const stands = fit ?? fitAlone(planting, crop, ground);
  // What stands at the foot of another crop climbs that.
  const held = heldBy(supportOf(planting, crop, stands.pattern === 'beside'), stands);
  // A perennial fills out over the years, and each year's plant is grown for its age.
  const grownCm = crop.perennial ? sizeCm : crop.spreadCm;
  return {
    plantingId: planting.id,
    bedId: bed.id,
    ...(region && { region }),
    cropName,
    glyph: crop.glyph,
    colour: crop.colour,
    positions: stands.positions,
    ...(held && { held }),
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

const heldKept = new WeakMap<Fit, Map<Support, Held>>();

/** What holds up plants that stand like this. Undefined when there is nothing to draw. */
function heldBy(kind: Support, fit: Fit): Held | undefined {
  if (kind === 'none' || kind === 'existing' || fit.pattern === 'scatter') return undefined;
  const kept = heldKept.get(fit) ?? new Map<Support, Held>();
  heldKept.set(fit, kept);
  const held = kept.get(kind) ?? { kind, pieces: supportPieces(kind, fit) };
  kept.set(kind, held);
  return held;
}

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
const keepAlone = keeping<Fit>(1000);

/** How a planting stands that has its ground to itself. */
function fitAlone(planting: Placed, crop: Crop, ground: Shape): Fit {
  const { layout, rowDirectionDeg, plantCount, seed } = planting;
  const spacing = spacingOf(crop, planting);
  // Only what is scattered goes by the seed, so beds that are set out alike share one answer.
  const shuffle = layout === 'broadcast' && seed;
  return keepAlone([ground, spacing, layout, rowDirectionDeg, plantCount, shuffle], () =>
    layout === 'broadcast'
      ? scattered(ground, crop.spreadCm, seed)
      : fitPlants(ground, spacing, layout, { rowDirectionDeg, plantCount }),
  );
}

/** Enough of a scattered crop to look like one, without drawing every seedling. */
const MOST_SCATTERED = 240;
/** Patches this much of their width apart join into one even cover. */
const PATCH_SHARE = 0.7;

const scatterCm = (ground: Shape, spreadCm: number): number =>
  Math.max(spreadCm * PATCH_SHARE, Math.sqrt(area(ground) / MOST_SCATTERED));

function scattered(ground: Shape, spreadCm: number, seed: number): Fit {
  const apartCm = scatterCm(ground, spreadCm);
  const spacing: Spacing = { inRowCm: apartCm, betweenRowCm: apartCm };
  const fit = fitPlants(ground, spacing, 'block');
  const positions = fit.positions.map(({ x, y }, n): PlantSpot => {
    const turn = random(seed, n * 2) * 2 * Math.PI;
    const reach = random(seed, n * 2 + 1) * apartCm * 0.45;
    const p = { x: x + Math.cos(turn) * reach, y: y + Math.sin(turn) * reach };
    return contains(ground, p) ? p : { x, y };
  });
  return { ...fit, pattern: 'scatter', positions: positions as Fit['positions'] };
}

/** A number from 0 to 1 that is always the same for the nth plant of a planting. */
function random(seed: number, n: number): number {
  const h = Math.imul((seed + 1) ^ Math.imul(n + 1, 0x9e3779b1), 0x85ebca6b);
  return ((h ^ (h >>> 15)) >>> 0) / 0x1_0000_0000;
}
