/** The parts of a bed that its plantings stand on. */
import { area, contains, localBedShape, samplePoints } from '../geometry';
import { blockSpacing } from '../spacing';
import type { Bed, Crop, Harvest, ISODate, Observation, Planting } from '../types';
import {
  type CropLookup,
  type Demand,
  type GroundSpell,
  groundSpell,
  isInGround,
  overLife,
  ripeningDay,
} from './crop-demand';
import { type DryLife, dryLife } from './priority';
import { daysToShow } from './season';

export interface Patch {
  planting: Planting;
  crop: Crop | undefined;
  spell: GroundSpell;
  /** The day from which it is left dry to ripen, for crops that want that. */
  ripensFrom: ISODate | null;
  /** Whether its season is over on a day, so that it is only waiting to be cleared. */
  isOverOn: (date: ISODate) => boolean;
  dryLife: DryLife;
  /** Days from sowing until its seed is up. 0 for what did not come from seed there. */
  daysToShow: number;
  /** Share of the bed that it needs, shared ground included. */
  share: number;
  /** How much of the ground it was given it needs, up to 1: little of it for two plants in a bed. */
  density: number;
  /** The share of its ground to pour on while it is small. */
  leastWetted: number;
  /** Which points of a grid over the bed it stands on, for telling where plantings overlap. */
  cells: number[];
}

const GRID = 24;
/** The roots of a single plant reach at least this far, about a spade's width each way. */
const LEAST_GROUND_CM2 = 20 * 20;
/** Of the ground that it was given, for a count of plants that is not to be trusted that far. */
const LEAST_DENSITY = 0.3;
/**
 * Someone with a can wets a strip about this wide along a row, and a ring about this far across
 * round a plant that stands by itself. These two are estimates of our own.
 */
const STRIP_CM = 20;
const RING_CM = 30;
/** FAO-56 (table 20) has a drip line wet 0.3 to 0.4 of the ground, and no can does with less. */
const LEAST_WETTED = 0.35;

/** Plantings that are, were or will be in this bed's ground. */
export function patchesOf(
  bed: Bed,
  plantings: Planting[],
  cropOf: CropLookup,
  today: ISODate,
  { harvests, observations }: { harvests?: Harvest[]; observations?: Observation[] } = {},
): Patch[] {
  const whole = area(bed.shape);
  const points = samplePoints(localBedShape(bed.shape), GRID);
  const standing = { cover: bed.cover, harvests, observations };
  return plantings.flatMap((planting) => {
    if (planting.bedId !== bed.id) return [];
    const crop = cropOf(planting.cropId);
    const spell = groundSpell(planting, crop, today, standing);
    if (!spell) return [];
    const { region } = planting;
    const given = region ? Math.min(whole, Math.max(LEAST_GROUND_CM2, area(region))) : whole;
    const density = densityOf(planting, crop, given);
    const cells = points.flatMap((p, i) => (!region || contains(region, p) ? [i] : []));
    return [
      {
        planting,
        crop,
        spell,
        ripensFrom: ripeningDay(planting, crop, today),
        isOverOn: overLife(planting, crop, today, standing),
        dryLife: dryLife(planting, crop, today, standing),
        daysToShow: daysToShow(planting, crop, standing),
        share: (density * given) / whole,
        density,
        leastWetted: leastWetted(planting, crop),
        cells,
      },
    ];
  });
}

/** How far apart its plants stand, along the row and across. */
function spacingOf(
  { layout, spacing }: Planting,
  crop: Crop,
): { alongCm: number; acrossCm: number } {
  const own = spacing ?? crop.spacing;
  if (layout !== 'block') return { alongCm: own.inRowCm, acrossCm: own.betweenRowCm };
  const each = blockSpacing(own);
  return { alongCm: each, acrossCm: each };
}

/** Three courgettes in a bed for six want half of it watered. All of it when nobody counted them. */
function densityOf(planting: Planting, crop: Crop | undefined, givenCm2: number): number {
  const { plantCount, layout } = planting;
  if (!crop || !plantCount || layout === 'broadcast') return 1;
  const { alongCm, acrossCm } = spacingOf(planting, crop);
  const wanted = (plantCount / (crop.spacing.perStation ?? 1)) * alongCm * acrossCm;
  return Math.min(1, Math.max(LEAST_DENSITY, wanted / givenCm2));
}

/** All of the ground where rows or plants stand close, or where seed was scattered. */
function leastWetted(planting: Planting, crop: Crop | undefined): number {
  if (!crop || planting.layout === 'broadcast') return 1;
  const { alongCm, acrossCm } = spacingOf(planting, crop);
  const pouredCm2 = Math.min(STRIP_CM * alongCm, Math.PI * (RING_CM / 2) ** 2);
  return Math.min(1, Math.max(LEAST_WETTED, pouredCm2 / (alongCm * acrossCm)));
}

/**
 * The share of the bed that each planting has to itself. Ground under several plantings, such as
 * lettuces between the parsnips, is split between them where there is not enough for all, so the
 * shares never add up to more than one.
 */
export function ownShares(patches: Patch[]): number[] {
  if (patches.length === 1) return patches.map((p) => p.share);
  const crowd = new Map<number, number>();
  for (const p of patches) for (const c of p.cells) crowd.set(c, (crowd.get(c) ?? 0) + p.density);
  return patches.map((p) => {
    if (p.cells.length === 0) return p.share; // too small for the grid to see
    const kept = (c: number) => 1 / Math.max(1, crowd.get(c) ?? 1);
    return (p.share * p.cells.reduce((sum, c) => sum + kept(c), 0)) / p.cells.length;
  });
}

export function presentOn(patches: Patch[], date: ISODate): Patch[] {
  return patches.filter((p) => isInGround(p.spell, date));
}

/** Bare soil: a crust that dries fast after rain and then slowly, down to about a spade's depth. */
const BARE = { rootCm: 30, depletionP: 0.5, kcDamp: 0.35, kcDry: 0.15 };

/** The bed as a whole: its crops by their share of the ground, and bare soil for the rest. */
export function wholeBedDemand(
  crops: { share: number; demand: Demand }[],
  isDamp: boolean,
): Demand {
  const bare = Math.max(0, 1 - crops.reduce((sum, c) => sum + c.share, 0));
  const mix = (of: (d: Demand) => number, onBare: number) =>
    crops.reduce((sum, c) => sum + of(c.demand) * c.share, onBare * bare);
  return {
    kc: mix((d) => d.kc, isDamp ? BARE.kcDamp : BARE.kcDry),
    canopy: mix((d) => d.canopy, 0),
    rootCm: mix((d) => d.rootCm, BARE.rootCm),
    depletionP: mix((d) => d.depletionP, BARE.depletionP),
    young: null,
    leaveDry: null,
    priority: { rank: 'next', because: null },
    patience: 0,
    wetted: 1,
  };
}
