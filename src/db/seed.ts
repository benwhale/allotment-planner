/** First run: turns docs/starter-plot.json into records, filling every gap from defaults. */
import { z } from 'zod';
import starterFile from '../../docs/starter-plot.json';
import {
  AreaSchema,
  BedSchema,
  type New,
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
  /** Not seeded yet: package C1 adds these with the crops they need (§4.6). */
  plantings: z
    .array(
      z.strictObject({
        bed: z.string(),
        cropId: z.string(),
        variety: z.string().optional(),
        status: z.string(),
        layout: z.string(),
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

/**
 * Adds the starter plot when the database has never held a plot, and says whether it did.
 * Safe to call twice at once: the check and the writes share one transaction.
 */
export async function seedIfEmpty(
  db: AllotmentDb,
  repo: Repo,
  starter: StarterPlot = starterPlot(),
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
      for (const [z, bed] of starter.beds.entries()) {
        await tx.add('beds', {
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
