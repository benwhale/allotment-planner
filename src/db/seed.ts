/** First run: turns docs/starter-plot.json into records, filling every gap from defaults. */
import { z } from 'zod';
import starterFile from '../../docs/starter-plot.json';
import { builtInCatalogue } from '../data/crops';
import { DEFAULT_TIME_ZONE, dateInZone, monthOf, onYear, yearOf } from '../domain/dates';
import { expectationOf } from '../domain/schedule';
import {
  AreaSchema,
  BedSchema,
  type Crop,
  type CropMethod,
  firstStageOf,
  type ISODate,
  MonthDaySchema,
  type New,
  type Planting,
  PlantingSchema,
  type Plot,
  PlotSchema,
  StructureSchema,
  TreeSchema,
} from '../domain/types';
import type { Repo } from './repo';
import type { AllotmentDb } from './schema';

/** A loose, hand-written layout. Anything left out gets a default. */
export const StarterPlotSchema = z.strictObject({
  $comment: z.string().optional(),
  plot: PlotSchema.pick({
    name: true,
    widthCm: true,
    heightCm: true,
    northBearingDeg: true,
    ground: true,
  }),
  areas: z.array(
    AreaSchema.pick({ kind: true, shape: true }).extend(
      AreaSchema.pick({
        name: true,
        surface: true,
        heightCm: true,
        evergreen: true,
        needsConfirm: true,
      }).partial().shape,
    ),
  ),
  beds: z.array(
    BedSchema.pick({ name: true, shape: true }).extend(
      BedSchema.pick({
        use: true,
        soil: true,
        soilDepthCm: true,
        raised: true,
        edging: true,
        cover: true,
        mulch: true,
        exposure: true,
        slope: true,
        needsConfirm: true,
        notes: true,
      }).partial().shape,
    ),
  ),
  trees: z.array(
    TreeSchema.pick({
      name: true,
      x: true,
      y: true,
      canopyRadiusCm: true,
      heightCm: true,
    }).extend(
      TreeSchema.pick({
        cropId: true,
        rootstock: true,
        rootFactor: true,
        evergreen: true,
        plantedYear: true,
        needsConfirm: true,
      }).partial().shape,
    ),
  ),
  structures: z.array(
    StructureSchema.pick({ kind: true, name: true, shape: true }).extend(
      StructureSchema.pick({ heightCm: true, needsConfirm: true }).partial().shape,
    ),
  ),
  /** What was already growing. The dates are guesses, so these are marked to be checked. */
  plantings: z
    .array(
      z.strictObject({
        bed: z.string(),
        cropId: PlantingSchema.shape.cropId,
        variety: z.string().optional(), // by name
        status: z.literal('growing'),
        layout: PlantingSchema.shape.layout,
        /** Roughly when it went into the ground. */
        startedAround: MonthDaySchema,
        /** How many growing seasons before the current one that was, for perennials. */
        seasonsAgo: z.int().nonnegative().default(0),
      }),
    )
    .default([]),
});
export type StarterPlot = z.infer<typeof StarterPlotSchema>;

export const starterPlot = (): StarterPlot => StarterPlotSchema.parse(starterFile);

export const plotDefaults: Plot['defaults'] = {
  soil: 'loam',
  wateringMethod: 'can',
  canLitres: 10,
  hoseLitresPerMin: 12,
};

type StarterPlanting = StarterPlot['plantings'][number];

/** The year in which crops standing in the ground today were started. */
const growingSeason = (today: ISODate): number =>
  monthOf(today) <= 4 ? yearOf(today) - 1 : yearOf(today);

/** When it went in: around the date given, and never later than today. */
function startedOn(p: StarterPlanting, today: ISODate): ISODate {
  const year = growingSeason(today) - p.seasonsAgo;
  const date = onYear(p.startedAround, year);
  return date > today ? onYear(p.startedAround, year - 1) : date;
}

/** The year a crop is first picked, which is the season it counts towards. */
function harvestYear(crop: Crop, method: CropMethod, started: ISODate): number {
  const planting = {
    methodId: method.id,
    plan: {},
    actual: { [firstStageOf[method.id]]: started },
  };
  const first = expectationOf(planting, { crop, today: started }).get('firstHarvest');
  return yearOf(first?.expected.from ?? started);
}

function starterPlanting(
  p: StarterPlanting,
  index: number,
  place: { plotId: string; bedId: string },
  today: ISODate,
): New<Planting> {
  const crop = builtInCatalogue.crop(p.cropId);
  const method = crop?.methods.find((m) => m.id === 'plants') ?? crop?.methods[0];
  if (!crop || !method) throw new Error(`The crop library has no ${p.cropId}`);
  const started = startedOn(p, today);
  return {
    ...place,
    cropId: p.cropId,
    ...(p.variety && {
      varietyId: crop.varieties.find((v) => v.name === p.variety)?.id,
      varietyName: p.variety,
    }),
    methodId: method.id,
    layout: p.layout,
    seasonYear: crop.perennial ? growingSeason(today) : harvestYear(crop, method, started),
    plan: {},
    actual: { [firstStageOf[method.id]]: started },
    seed: index + 1,
    needsConfirm: true,
    notes:
      'Already growing when the plot was set up. The planting date is a guess, so change it if you know better.',
  };
}

/**
 * Adds the starter plot when the database has never held a plot, and says whether it did.
 * Safe to call twice at once: the check and the writes share one transaction.
 */
export async function seedIfEmpty(
  db: AllotmentDb,
  repo: Repo,
  starter: StarterPlot = starterPlot(),
  today: ISODate = dateInZone(Date.now(), DEFAULT_TIME_ZONE),
): Promise<boolean> {
  const { result } = await repo.transaction(
    'Starter plot',
    async (tx) => {
      if ((await db.plots.count()) > 0) return false;
      const newPlot: New<Plot> = { ...starter.plot, defaults: plotDefaults };
      const { id: plotId } = await tx.add('plots', newPlot);
      for (const [z, area] of starter.areas.entries()) {
        await tx.add('areas', { ...area, plotId, z });
      }
      const bedIds = new Map<string, string>();
      for (const [z, bed] of starter.beds.entries()) {
        const { id } = await tx.add('beds', {
          use: 'annual',
          soil: plotDefaults.soil,
          soilDepthCm: null,
          raised: false,
          cover: 'open',
          mulch: 'none',
          exposure: 'normal',
          slope: false,
          ...bed,
          plotId,
          z,
        });
        bedIds.set(bed.name, id);
      }
      for (const [i, planting] of starter.plantings.entries()) {
        const bedId = bedIds.get(planting.bed);
        if (!bedId) throw new Error(`The starter plot has no ${planting.bed}`);
        await tx.add('plantings', starterPlanting(planting, i, { plotId, bedId }, today));
      }
      for (const tree of starter.trees) {
        await tx.add('trees', { evergreen: false, ...tree, plotId });
      }
      for (const [z, structure] of starter.structures.entries()) {
        await tx.add('structures', { ...structure, plotId, z });
      }
      return true;
    },
    { undoable: false },
  );
  return result;
}
