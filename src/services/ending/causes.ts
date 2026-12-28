/** Why a crop came to nothing, by name. */
import { problemById } from '@/data/problems';
import { monthOf } from '@/domain/dates';
import { methodOf } from '@/domain/schedule';
import type { Crop, Failure, ISODate, Planting, Problem } from '@/domain/types';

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
export function causesFor(
  crop: Crop,
  planting: Pick<Planting, 'methodId'> & Partial<Pick<Planting, 'actual'>>,
  on: ISODate,
): Cause[] {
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
  const { plantOut, firstHarvest } = planting.actual ?? {};
  const canFailToShow = germinationDays !== undefined && !(plantOut ?? firstHarvest);
  const plain = (Object.keys(WORDS) as Failure['cause'][])
    .filter((cause) => cause !== 'no-show' || canFailToShow)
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

/** The answer that was chosen, with what the user wrote about it. */
export function whyOf(causes: readonly Cause[], id: string, note?: string): Failure | undefined {
  const why = causes.find((cause) => cause.id === id)?.why;
  return why && { ...why, ...(note && { note }) };
}

/** 'Late blight', 'Never came up'. Undefined when nobody knows, or has said. */
export function causeWords(why: Failure | undefined): string | undefined {
  if (!why) return undefined;
  const name = why.problemId && problemById(why.problemId)?.name;
  return name || (why.cause === 'unknown' || why.cause === 'other' ? undefined : WORDS[why.cause]);
}
