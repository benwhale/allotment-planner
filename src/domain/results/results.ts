/**
 * How each crop did on this plot the last time it was grown, from what was written down while it
 * grew. Nobody is asked for a verdict: it comes from the failures, the harvests and the problems.
 */
import { groupBy } from '../group-by';
import { growersGet } from '../grow-list/growers';
import { yieldOf } from '../grow-list/numbers';
import { isLifted, isPerennial } from '../schedule';
import { countedAs } from '../tasks/harvest';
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
  /** The varieties that were picked and of which nothing failed, where another one did. */
  cameThrough: string[];
  picked: { times: number; amount: Amount };
  /** What else was seen on it that did more than a little harm. The worst comes first. */
  problems: Pick<ProblemLog, 'problemId' | 'title'>[];
  /** The seasons before in which all of it failed, the latest first. */
  failedBefore: number[];
}

const STARTS = ['sowIndoors', 'sowDirect', 'plantOut'] as const;

/**
 * One that was planned and never went in is marked as failed too, but the crop did nothing wrong. At
 * most it has the day on which it was given up. So has one that was in the ground before the app knew
 * of it, but that one has no start in its plan.
 */
export const wasStarted = ({ actual, plan }: Pick<Planting, 'actual' | 'plan'>): boolean =>
  Object.keys(actual).some((stage) => stage !== 'clear') ||
  (actual.clear !== undefined && !STARTS.some((stage) => plan[stage]));

/** It has a day to start on, and nobody has noted that it was started. */
export const isOnlyPlanned = (row: Pick<Planting, 'actual' | 'plan'>): boolean =>
  !wasStarted(row) && STARTS.some((stage) => row.plan[stage]);

/** In a season up to this one, by the id of the crop. */
export function resultsUntil(
  season: number,
  records: ResultRecords,
): ReadonlyMap<string, CropResult> {
  const byPlanting = <T extends { plantingId?: string | undefined }>(rows: readonly T[]) =>
    groupBy(rows, (row) => row.plantingId);
  const harvests = byPlanting(records.harvests);
  const problems = byPlanting(records.problemLogs);
  const grown = records.plantings.filter(
    (row) => row.seasonYear <= season && (harvests.has(row.id) || wasStarted(row)),
  );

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
  // One that is still small may fail yet.
  const isPicked = new Set(about.harvests.map(({ plantingId }) => plantingId));
  const others = sown.filter((row) => !row.failed && isPicked.has(row.id)).map(about.nameOf);
  const picked = { times: about.harvests.length, amount: sumOf(about.harvests) };
  const causes = new Set(failures.map(({ why }) => why?.problemId));
  const seen = about.problems
    .filter(
      ({ severity, problemId }) => severity >= NOTABLE && !(problemId && causes.has(problemId)),
    )
    .sort((a, b) => b.severity - a.severity);
  if (failures.length === 0 && picked.times === 0 && seen.length === 0) return null;

  const plants = {
    plants: sown.reduce((sum, { plantCount = 0 }) => sum + plantCount, 0),
    isAll: sown.every(({ plantCount }) => plantCount),
  };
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

/** About what each holds, and how much is plenty where nobody has a figure. Our own judgement. */
const HOLDS_KG = { trug: 3, bowl: 0.5, handful: 0.1 } as const;
const PLENTY_KG = 1.5;

/** One plant gives several, so their number says nothing about how many plants did well. */
const SEVERAL_EACH: ReadonlySet<string> = new Set([
  'potato-first-early',
  'potato-second-early',
  'potato-maincrop',
  'shallot',
]);

/**
 * Heads and fruits that are counted, where a plant gives more than one or the crop does not say that
 * it comes by the head. The RHS lets two or three pumpkins grow on a plant.
 */
const HEADS_EACH: Readonly<Record<string, number>> = {
  pumpkin: 2,
  'spring-cabbage': 1,
  'winter-squash': 2,
};

/** How many a plant gives, for what is counted by the head. */
function headsEach(crop: Crop): number | undefined {
  if (SEVERAL_EACH.has(crop.id)) return undefined;
  return HEADS_EACH[crop.id] ?? (isLifted(crop) || countedAs(crop) ? 1 : undefined);
}

/**
 * At least half of what so many plants should give, by number or by weight. By weight it is also
 * enough to have what the middle one of the UK's growers gets from that ground, because plants that
 * do well give far more than that. Where nobody has a figure it is about three bowls, and never less
 * than that where only some of the plants were counted.
 */
function isPlenty(
  crop: Crop,
  { plants, isAll }: { plants: number; isAll: boolean },
  { g, count, rough }: Amount,
): boolean {
  const { amount, unit } = yieldOf(crop, plants) ?? {};
  const number = unit ? amount : (headsEach(crop) ?? 0) * plants;
  if (isAll && number && count >= number / 2) return true;
  const kg =
    g / 1000 +
    rough.trug * HOLDS_KG.trug +
    rough.bowl * HOLDS_KG.bowl +
    rough.handful * HOLDS_KG.handful;
  const usual = growersGet(crop, plants)?.middle ?? Number.POSITIVE_INFINITY;
  const enough = amount && !unit ? Math.min(amount / 2, usual) : PLENTY_KG;
  return kg >= (isAll ? enough : Math.max(enough, PLENTY_KG));
}
