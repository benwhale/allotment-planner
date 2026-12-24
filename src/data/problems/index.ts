/**
 * Pests, diseases and disorders. One file per problem in this folder, picked up automatically, as
 * with the crops. A crop says which of them it gets and how badly (`Crop.problems`).
 *
 * What the fields mean:
 * - `affects` holds a rotation group when most of the group gets it, so that a crop the user adds
 *   to the group is covered too, and otherwise single crops.
 * - `riskWindows` are the dates to keep a crop covered or a trap out, in an ordinary year in the
 *   middle of England. They come from the flight times in `sources`.
 * - `soilPersistenceYears` is how long to keep the crops it affects out of a bed that had it. One
 *   year means that the pest winters in the soil and would hatch under next year's cover. The
 *   sources of crown rot and sweetcorn smut only say "several years", and that of mint rust gives
 *   no time at all, so those three figures are our own judgement.
 */
import type { Crop, Problem } from '../../domain/types';

const files = import.meta.glob<Problem>(['./*.ts', '!./index.ts'], {
  eager: true,
  import: 'default',
});

/** By file name, for the test that checks each file is named after its problem. */
export const problemFiles: Readonly<Record<string, Problem>> = files;

export const builtInProblems: readonly Problem[] = Object.values(files).sort((a, b) =>
  a.name.localeCompare(b.name, 'en'),
);

const byId = new Map(builtInProblems.map((p) => [p.id, p]));

export const problemById = (id: string): Problem | undefined => byId.get(id);

/** Whether a crop can get a problem, by itself or as one of its rotation group. */
export const affectsCrop = (
  { affects }: Pick<Problem, 'affects'>,
  { id, rotationGroup }: Pick<Crop, 'id' | 'rotationGroup'>,
): boolean => affects.includes(id) || affects.includes(rotationGroup);

export interface CropProblem {
  problem: Problem;
  severity: Crop['problems'][number]['severity'];
}

/** What a crop is known to get, worst first. */
export const problemsOf = (crop: Pick<Crop, 'problems'>): CropProblem[] =>
  crop.problems
    .flatMap(({ problemId, severity }) => {
      const problem = problemById(problemId);
      return problem ? [{ problem, severity }] : [];
    })
    .sort((a, b) => b.severity - a.severity);
