/** Crops that came to nothing: those that failed, and those that never went in. */
import { problemById } from '@/data/problems';
import { monthOf } from '../dates';
import type { Crop, Failure, ISODate, Planting, Problem } from '../types';
import { methodOf } from './crop';

/** It was planned, and left out before anything was sown or planted. */
export const isLeftOutOf = ({
  failed,
  plan,
  actual,
}: Pick<Planting, 'failed' | 'plan' | 'actual'>): boolean =>
  Boolean(failed) && !hasStart(actual) && hasStart(plan);

const hasStart = (stages: Partial<Record<'sowIndoors' | 'sowDirect' | 'plantOut', unknown>>) =>
  Boolean(stages.sowIndoors ?? stages.sowDirect ?? stages.plantOut);

/** One answer to why a crop failed. */
export interface Cause {
  id: string;
  label: string;
  why: Failure;
}

const WORDS: Record<Failure['cause'], string> = {
  'no-show': 'Never came up',
  pest: 'Eaten by a pest',
  disease: 'A disease',
  weather: 'Frost or bad weather',
  dry: 'Dried out',
  bolted: 'Ran to seed',
  'no-time': 'No time for it',
  other: 'Something else',
  unknown: 'Not sure',
};

/** More names than this are a list to study. */
const MOST_PROBLEMS = 4;
/** What a crop gets only slightly is not what it died of. */
const LEAST_SEVERITY = 2;

const causeOf = ({ id, kind }: Problem): Failure['cause'] => {
  if (kind !== 'disorder') return kind;
  if (id === 'bolting') return 'bolted';
  return id === 'frost-damage' || id === 'wind-damage' ? 'weather' : 'other';
};

/** What can have gone wrong: first what this crop is known for at that time of year, by name. */
export function causesFor(crop: Crop, planting: Pick<Planting, 'methodId'>, on: ISODate): Cause[] {
  const month = monthOf(on);
  const known = crop.problems
    .filter(({ severity }) => severity >= LEAST_SEVERITY)
    .sort((a, b) => b.severity - a.severity)
    .flatMap(({ problemId }) => problemById(problemId) ?? [])
    // Bolting and frost have a plain answer of their own.
    .filter((problem) => !['bolted', 'weather'].includes(causeOf(problem)))
    .filter(({ activeMonths }) => activeMonths.length === 0 || activeMonths.includes(month))
    .slice(0, MOST_PROBLEMS)
    .map((problem): Cause => {
      const why = { cause: causeOf(problem), problemId: problem.id };
      return { id: problem.id, label: problem.name, why };
    });
  const { germinationDays } = methodOf(crop, planting.methodId);
  const plain = (Object.keys(WORDS) as Failure['cause'][])
    .filter((cause) => cause !== 'no-show' || germinationDays !== undefined)
    .map((cause): Cause => {
      const isMore = known.some(({ why }) => why.cause === cause);
      const label = isMore && cause === 'pest' ? 'Another pest' : WORDS[cause];
      return {
        id: cause,
        label: isMore && cause === 'disease' ? 'Another disease' : label,
        why: { cause },
      };
    });
  return [...known, ...plain];
}

/** 'Late blight', 'Never came up'. Undefined when nobody knows, or has said. */
export function causeWords(why: Failure | undefined): string | undefined {
  if (!why) return undefined;
  const name = why.problemId && problemById(why.problemId)?.name;
  return name || (why.cause === 'unknown' || why.cause === 'other' ? undefined : WORDS[why.cause]);
}
