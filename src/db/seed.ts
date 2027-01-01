/** First run: turns docs/starter-plot.json into records, filling every gap from defaults. */
import { z } from 'zod';
import starterFile from '../../docs/starter-plot.json';
import { builtInCatalogue } from '../data/crops';
import { DEFAULT_TIME_ZONE, dateInZone, monthOf, onYear, yearOf } from '../domain/dates';
import { expectationOf, isDate } from '../domain/schedule';
import {
  AreaSchema,
  BedSchema,
  type Crop,
  type CropMethod,
  firstStageOf,
  type ISODate,
  ISODateSchema,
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
  /** What was already growing. */
  plantings: z
    .array(
      z.strictObject({
        bed: z.string(),
        cropId: PlantingSchema.shape.cropId,
        variety: z.string().optional(), // by name
        status: z.literal('growing'),
        layout: PlantingSchema.shape.layout,
        /**
         * Roughly when it went into the ground: the time of year for a crop of the season that is
         * standing now, or a date. Absent for a perennial that has been there for longer than
         * anyone remembers.
         */
        startedAround: z.union([MonthDaySchema, ISODateSchema]).optional(),
        /** Its date is a guess, so it is marked to be checked. False once the owner has told us. */
        needsConfirm: z.boolean().default(true),
        notes: PlantingSchema.shape.notes,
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
function startedOn({ startedAround: around }: StarterPlanting, today: ISODate): ISODate | null {
  if (!around) return null;
  if (around.length > 5) return around > today ? today : around;
  const year = growingSeason(today);
  const date = onYear(around, year);
  return date > today ? onYear(around, year - 1) : date;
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

/** The crop, and how it was grown: from plants where that is usual. */
function grownAs({ cropId }: StarterPlanting): { crop: Crop; method: CropMethod } {
  const crop = builtInCatalogue.crop(cropId);
  const method = crop?.methods.find((m) => m.id === 'plants') ?? crop?.methods[0];
  if (!crop || !method) throw new Error(`The crop library has no ${cropId}`);
  return { crop, method };
}

function starterPlanting(
  p: StarterPlanting,
  index: number,
  place: { plotId: string; bedId: string },
  today: ISODate,
): New<Planting> {
  const { crop, method } = grownAs(p);
  const start = startOf(p, method, today);
  const started = start.actual[firstStageOf[method.id]];
  if (!started && !crop.perennial) throw new Error(`When was the ${p.cropId} started?`);
  return {
    ...place,
    cropId: p.cropId,
    ...(p.variety && {
      varietyId: crop.varieties.find((v) => v.name === p.variety)?.id,
      varietyName: p.variety,
    }),
    methodId: method.id,
    layout: p.layout,
    seasonYear:
      crop.perennial || !started ? growingSeason(today) : harvestYear(crop, method, started),
    plan: {},
    seed: index + 1,
    ...start,
  };
}

const GUESSED =
  'Already growing when the plot was set up. The planting date is a guess, so change it if you know better.';

/** Since when it has been there, and whether that is still a guess. */
function startOf(
  p: StarterPlanting,
  method: CropMethod,
  today: ISODate,
): Pick<Planting, 'actual' | 'needsConfirm' | 'notes'> {
  const started = startedOn(p, today);
  return {
    actual: started ? { [firstStageOf[method.id]]: started } : {},
    needsConfirm: p.needsConfirm || undefined,
    notes: p.notes ?? GUESSED,
  };
}

/**
 * Adds the starter plot when the database has never held a plot, and says whether it did. The app
 * then welcomes its user first, which a plot from before does not need.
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
      // True again as soon as anything is entered, however somebody got past the welcome.
      await repo.setSetting('onboardingChecklist', { welcome: false });
      return true;
    },
    { undoable: false },
  );
  return result;
}

/** What this file guessed at first about plants that the owner has told us about since. */
const OLD_GUESSES: Readonly<Record<string, ISODate>> = {
  rhubarb: '2023-11-15',
  strawberry: '2024-08-20',
};

/**
 * Brings a plot that was set up with those guesses in line with the starter plot. What the user
 * has changed, confirmed or deleted since stays as it is. This can go once every plot from before
 * 24 December 2026 has been opened.
 */
export async function correctGuesses(
  db: AllotmentDb,
  repo: Repo,
  starter: StarterPlot = starterPlot(),
  today: ISODate = dateInZone(Date.now(), DEFAULT_TIME_ZONE),
): Promise<void> {
  await repo.transaction(
    'Starter plot',
    async (tx) => {
      for (const p of starter.plantings) {
        const guess = OLD_GUESSES[p.cropId];
        if (!guess) continue;
        const rows = db.plantings.filter(
          (row) =>
            row.cropId === p.cropId &&
            row.deletedAt === null &&
            row.needsConfirm === true &&
            row.actual.plantOut === guess,
        );
        for (const { id, actual, plan, pinned = [], notes } of await rows.toArray()) {
          const start = startOf(p, grownAs(p).method, today);
          const { plantOut: _, ...since } = actual;
          // The dates that were worked out from the guess go with it. Those that the user set stay.
          const own = pinned
            .filter(isDate)
            .flatMap(({ stage }) => (plan[stage] ? [[stage, plan[stage]]] : []));
          await tx.update('plantings', id, {
            ...start,
            actual: { ...start.actual, ...since },
            plan: Object.fromEntries(own),
            notes: notes === GUESSED ? start.notes : notes,
          });
        }
      }
    },
    { undoable: false },
  );
}
