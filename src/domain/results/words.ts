import { groupBy } from '../group-by';
import { capital, listOf, small } from '../reasons';
import type { Failure, Variety } from '../types';
import { type Amount, totalWords } from './amounts';
import type { CropResult, FailedSowing } from './results';

type NameOf = ((problemId: string) => string | undefined) | undefined;

const CAUSES: Record<Failure['cause'], string> = {
  'no-show': 'the seed never came up',
  pest: 'a pest',
  disease: 'a disease',
  weather: 'the weather',
  dry: 'too dry',
  bolted: 'it ran to seed',
  'no-time': 'no time for it',
  other: '',
  unknown: '',
};

/** 'blight', or an owner's own words. Empty where nobody knows. */
export function causeWords({ cause, problemId, note }: Failure, nameOf: NameOf): string {
  const problem = problemId && nameOf?.(problemId);
  return (problem ? small(problem) : CAUSES[cause]) || (note ?? '');
}

const times = (count: number) => (count === 1 ? 'once' : count === 2 ? 'twice' : `${count} times`);

/** '20 in all', or '1 trug and 20 counted' */
const pickedWords = (amount: Amount): string =>
  amount.count > 0
    ? listOf(
        [
          totalWords({ ...amount, count: 0 }),
          `${amount.count} ${totalWords({ ...amount, count: 0 }) ? 'counted' : 'in all'}`,
        ].filter(Boolean),
        'and',
      )
    : totalWords(amount);

const TITLES: Record<CropResult['outcome'], string> = {
  failed: 'Failed',
  partly: 'Partly failed',
  well: 'Did well',
  grown: 'Grown',
};

/** 'Failed in 2027', and 'Failed in 2027 and 2026' where it did so before. */
export function resultTitle({ outcome, season, failedBefore }: CropResult): string {
  const years = outcome === 'failed' ? [season, ...failedBefore] : [season];
  return `${TITLES[outcome]} in ${listOf(years.map(String), 'and')}`;
}

/** Each cause once, with the varieties it took where that tells them apart. */
function failureWords(failures: readonly FailedSowing[], nameOf: NameOf): string[] {
  const isTold = new Set(failures.map(({ varietyName }) => varietyName)).size > 1;
  const byCause = groupBy(failures, ({ why }) => (why ? causeWords(why, nameOf) : ''));
  return [...byCause].flatMap(([cause, those]) => {
    if (!cause) return [];
    const names = [...new Set(those.flatMap(({ varietyName }) => varietyName ?? []))];
    return [
      isTold && names.length > 0 ? `${listOf(names, 'and')}: ${cause}.` : `${capital(cause)}.`,
    ];
  });
}

/** 'Blight. Crimson Crush came through. Picked 4 times: 2 trugs and 1 bowl.' */
export function resultDetail(result: CropResult, nameOf: NameOf): string {
  const { outcome, sowings, failures, cameThrough, picked, problems, failedBefore } = result;
  const seen = problems.map(({ problemId, title }) =>
    small((problemId && nameOf?.(problemId)) || title),
  );
  const sentences = [
    sowings > 1 && failures.length > 0 && failures.length < sowings
      ? `${failures.length} of ${sowings} sowings.`
      : '',
    ...failureWords(failures, nameOf),
    cameThrough.length > 0 ? `${listOf(cameThrough, 'and')} came through.` : '',
    picked.times > 0 ? `Picked ${times(picked.times)}: ${pickedWords(picked.amount)}.` : '',
    seen.length > 0 ? `Trouble with ${listOf(seen, 'and')}.` : '',
    outcome !== 'failed' && failedBefore.length > 0
      ? `It failed in ${listOf(failedBefore.map(String), 'and')}.`
      : '',
  ];
  return sentences.filter(Boolean).join(' ');
}

const MOST_NAMED = 2;

/**
 * 'Crimson Crush and Mountain Magic resist blight.' Empty where the library knows of none, or where
 * the variety that is wanted now is one.
 */
export function resistantWords(
  { crop, failures }: CropResult,
  nameOf: NameOf,
  wanted?: Variety,
): string {
  const failed = new Set(failures.map(({ varietyName }) => varietyName));
  for (const { why } of failures) {
    const id = why?.problemId;
    const problem = id && nameOf?.(id);
    if (!problem || wanted?.resistances?.includes(id)) continue;
    const names = crop.varieties
      .filter((one) => one.resistances?.includes(id) && !failed.has(one.name))
      .slice(0, MOST_NAMED)
      .map(({ name }) => name);
    if (names.length === 0) continue;
    return `${listOf(names, 'and')} ${names.length === 1 ? 'resists' : 'resist'} ${small(problem)}.`;
  }
  return '';
}

/** The same as one title and what follows it, with what could be grown instead of what failed. */
export const resultWords = (result: CropResult, nameOf: NameOf, wanted?: Variety) => ({
  title: `${resultTitle(result)}.`,
  detail: [resultDetail(result, nameOf), resistantWords(result, nameOf, wanted)]
    .filter(Boolean)
    .join(' '),
});

/** Whether it speaks against growing the crop in the same way again. */
export const isWarning = ({ outcome }: Pick<CropResult, 'outcome'>): boolean =>
  outcome === 'failed' || outcome === 'partly';
