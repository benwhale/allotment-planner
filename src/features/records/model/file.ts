/**
 * A file of records to add to the plot, such as what grew in each bed last year. It names beds and
 * holds no ids, so it fits any copy of the plot. Unlike a backup, it replaces nothing: see `plan.ts`.
 */
import { z } from 'zod';
import { refiled } from '@/data/crops';
import { AmendmentSchema, AreaSchema, PlantingSchema, StructureSchema } from '@/domain/types';

const bed = z.string().min(1);
const name = z.string().min(1);

const PlantingEntrySchema = PlantingSchema.pick({
  cropId: true,
  varietyId: true,
  varietyName: true,
  methodId: true,
  region: true, // left out = the whole bed
  layout: true,
  spacing: true,
  plantCount: true,
  rowDirectionDeg: true,
  seasonYear: true,
  actual: true,
  failed: true,
  needsConfirm: true,
  notes: true,
}).extend({ bed });
export type PlantingEntry = z.infer<typeof PlantingEntrySchema>;

const { id, createdAt, updatedAt, deletedAt, rev, bedId, ...line } = AmendmentSchema.shape;
const LedgerEntrySchema = z.strictObject({ ...line, bed }).refine(
  // What a line has to say is written once, in the contract.
  ({ bed: bedId, ...entry }) =>
    AmendmentSchema.safeParse({
      ...entry,
      bedId,
      id: 'new',
      createdAt: 0,
      updatedAt: 0,
      deletedAt: null,
      rev: 1,
    }).success,
  { error: 'Not a whole line for the ledger' },
);
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>;

const AreaEntrySchema = AreaSchema.pick({
  shape: true,
  kind: true,
  surface: true,
  heightCm: true,
  evergreen: true,
  needsConfirm: true,
}).extend({ name });
export type AreaEntry = z.infer<typeof AreaEntrySchema>;

const StructureEntrySchema = StructureSchema.pick({
  name: true,
  shape: true,
  kind: true,
  heightCm: true,
  needsConfirm: true,
});
export type StructureEntry = z.infer<typeof StructureEntrySchema>;

const RecordsFileSchema = z
  .strictObject({
    app: z.literal('allotment-planner'),
    kind: z.literal('records'),
    version: z.literal(1),
    title: z.string().min(1),
    plantings: z.array(PlantingEntrySchema).default([]),
    ledger: z.array(LedgerEntrySchema).default([]),
    areas: z.array(AreaEntrySchema).default([]),
    structures: z.array(StructureEntrySchema).default([]),
    /** What the map shows that is not there, by name. Never beds: they hold crops. */
    gone: z.array(z.strictObject({ table: z.enum(['areas', 'structures']), name })).default([]),
  })
  .refine(
    // It would come and go each time that the file is added.
    ({ gone, ...added }) =>
      gone.every((g) =>
        added[g.table].every((a) => a.name.trim().toLowerCase() !== g.name.trim().toLowerCase()),
      ),
    { error: 'Something is both there and gone' },
  );
export type RecordsFile = z.infer<typeof RecordsFileSchema>;

export type FileProblem = 'not-records' | 'backup' | 'newer' | 'damaged';

const HeadSchema = z.object({
  app: z.literal('allotment-planner'),
  kind: z.string().optional(),
  version: z.number().optional(),
});

/** Checks the whole file before anything of it is shown. */
export function readRecords(text: string): RecordsFile | FileProblem {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return 'not-records';
  }
  const head = HeadSchema.safeParse(json);
  if (!head.success) return 'not-records';
  if (head.data.kind !== 'records') return 'backup';
  if ((head.data.version ?? 0) > 1) return 'newer';
  const file = RecordsFileSchema.safeParse(json);
  if (!file.success) return 'damaged';
  // A file from before is compared with a plot on which these have been put right.
  const plantings = file.data.plantings.map((entry) => ({ ...entry, ...refiled(entry) }));
  return { ...file.data, plantings };
}
