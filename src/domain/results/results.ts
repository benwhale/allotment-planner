/**
 * How each crop did on this plot the last time it was grown, from what was written down while it
 * grew. Nobody is asked for a verdict: it comes from the failures, the harvests and the problems.
 */
import { groupBy } from '../group-by';
import { yieldOf } from '../grow-list/numbers';
import { isLifted, isPerennial } from '../schedule';
import type { Crop, Failure, Harvest, Planting, ProblemLog, Variety } from '../types';
import { type Amount, sumOf } from './amounts';

export interface ResultRecords {
  plantings: readonly Planting[];
  harvests: readonly Harvest[];
  problemLogs: readonly ProblemLog[];
  crop: (id: string) => Crop | undefined;
  variety: (cropId: string, varietyId: string | undefined) => Variety | undefined;
}

export interface FailedSowing {
  /** Absent = nobody has said. */
  why: Failure | undefined;
  varietyName: string | undefined;
}

export interface CropResult {
  crop: Crop;
  /** The latest season with anything to tell. */
  season: number;
  /**
   * `failed`: all of it, and nothing was picked. `partly`: some of it failed, or it did after some
   * was picked. `well`: none failed and it gave plenty. `grown`: it gave something, or had problems.
   */
  outcome: 'failed' | 'partly' | 'well' | 'grown';
  /** How many sowings or plantings were started. */
  sowings: number;
  failures: FailedSowing[];
  /** The varieties of which nothing failed, where another one did. */
  cameThrough: string[];
  picked: { times: number; amount: Amount };
  /** What else was seen on it that did more than a little harm. The worst comes first. */
  problems: Pick<ProblemLog, 'problemId' | 'title'>[];
  /** The seasons before in which all of it failed, the latest first. */
  failedBefore: number[];
}

/** In a season up to this one, by the id of the crop. */
export function resultsUntil(
  season: number,
  records: ResultRecords,
): ReadonlyMap<string, CropResult> {
  const byPlanting = <T extends { plantingId?: string | undefined }>(rows: readonly T[]) =>
    groupBy(rows, (row) => row.plantingId);
  const harvests = byPlanting(records.harvests);
  const problems = byPlanting(records.problemLogs);
  // One that was planned and never went in is marked as failed too, but the crop did nothing wrong.
  const isStarted = ({ id, actual }: Planting) =>
    harvests.has(id) || Object.keys(actual).length > 0;
  const grown = records.plantings.filter((row) => row.seasonYear <= season && isStarted(row));

  const results = new Map<string, CropResult>();
  for (const [cropId, rows] of groupBy(grown, (row) => row.cropId)) {
    const crop = records.crop(cropId);
    // What stays has no last season to go by, and a green manure is not grown to be picked.
    if (!crop || isPerennial(crop) || crop.category === 'green-manure') continue;
    const seasons = [...groupBy(rows, (row) => row.seasonYear)]
      .sort(([a], [b]) => b - a)
      .flatMap(([year, sown]) => {
        const result = seasonOf(crop, sown, {
          harvests: sown.flatMap(({ id }) => harvests.get(id) ?? []),
          problems: sown.flatMap(({ id }) => problems.get(id) ?? []),
          nameOf: ({ varietyId, varietyName }) =>
            records.variety(cropId, varietyId)?.name ?? varietyName,
        });
        return result ? [{ ...result, season: year }] : [];
      });
    const [last, ...before] = seasons;
    if (!last) continue;
    const failedBefore = before.filter((one) => one.outcome === 'failed').map((one) => one.season);
    results.set(cropId, { ...last, crop, failedBefore });
  }
  return results;
}

/** Of a problem that was logged: 1 is a few, 2 is some and 3 is bad. */
const NOTABLE = 2;
const SEVERE = 3;

function seasonOf(
  crop: Crop,
  sown: readonly Planting[],
  about: {
    harvests: readonly Harvest[];
    problems: readonly ProblemLog[];
    nameOf: (planting: Planting) => string | undefined;
  },
): Omit<CropResult, 'crop' | 'season' | 'failedBefore'> | null {
  const failed = sown.filter((row) => row.failed);
  const failures = failed.map((row) => ({ why: row.failedWhy, varietyName: about.nameOf(row) }));
  const failedNames = new Set(failures.map(({ varietyName }) => varietyName));
  const others = sown.filter((row) => !row.failed).map(about.nameOf);
  const picked = { times: about.harvests.length, amount: sumOf(about.harvests) };
  const causes = new Set(failures.map(({ why }) => why?.problemId));
  const seen = about.problems
    .filter(
      ({ severity, problemId }) => severity >= NOTABLE && !(problemId && causes.has(problemId)),
    )
    .sort((a, b) => b.severity - a.severity);
  if (failures.length === 0 && picked.times === 0 && seen.length === 0) return null;

  const plants = sown.reduce((sum, row) => sum + (row.plantCount ?? 0), 0);
  let outcome: CropResult['outcome'] = 'grown';
  if (failures.length > 0) {
    outcome = failures.length === sown.length && picked.times === 0 ? 'failed' : 'partly';
  } else if (seen[0]?.severity !== SEVERE && isPlenty(crop, plants, picked.amount)) {
    outcome = 'well';
  }
  return {
    outcome,
    sowings: sown.length,
    failures,
    cameThrough:
      failures.length > 0
        ? [...new Set(others.filter((name) => name !== undefined))].filter(
            (name) => !failedNames.has(name),
          )
        : [],
    picked,
    problems: [...new Map(seen.map((log) => [log.problemId ?? log.title, log])).values()].map(
      ({ problemId, title }) => ({ title, ...(problemId && { problemId }) }),
    ),
  };
}

/** What a trug and a handful are worth in bowls, and a bowl in grams. Our own judgement. */
const BOWLS = { trug: 3, bowl: 1, handful: 1 / 3 } as const;
const BOWL_G = 500;
const PLENTY_BOWLS = 3;

/** At least half of what so many plants should give, or else about a trug. */
function isPlenty(crop: Crop, plants: number, { g, count, rough }: Amount): boolean {
  const expected = plants > 0 ? yieldOf(crop, plants) : null;
  const measured = expected?.unit ? count : g / 1000;
  if (expected && measured > 0 && measured >= expected.amount / 2) return true;
  if (isLifted(crop) && plants > 0 && count >= plants / 2) return true;
  const bowls =
    rough.trug * BOWLS.trug + rough.bowl * BOWLS.bowl + rough.handful * BOWLS.handful + g / BOWL_G;
  return bowls >= PLENTY_BOWLS - 1e-6;
}
