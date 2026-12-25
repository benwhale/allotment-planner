/** What a problem does, when and to what: for its row under a crop, and for its own page. */
import { affectsCrop, type CropProblem, problemById } from '@/data/problems';
import { monthOf, yearOf } from '@/domain/dates';
import type { Records } from '@/domain/grow-list/beds';
import { capital, monthWords, spellsOf } from '@/domain/reasons';
import { soilDiseases } from '@/domain/rotation';
import type { Bed, Crop, ISODate, Problem } from '@/domain/types';
import type { YearBar } from '@/ui/YearChart';
import { datesOf, MONTHS, yearlyWindow } from './months';
import { seasonWords } from './words';

const HARM: Record<CropProblem['severity'], string> = {
  1: 'Rarely serious',
  2: 'Can spoil some of the crop',
  3: 'Can ruin the crop',
};

/** 'Can ruin the crop. June to September.' */
export const harmWords = ({ problem, severity }: CropProblem): string =>
  `${HARM[severity]}. ${capital(monthWords(problem.activeMonths))}.`;

export const KINDS: Record<Problem['kind'], string> = {
  pest: 'Pest',
  disease: 'Disease',
  disorder: 'Disorder',
};

/** When it is about, and when to keep it off, over the year. */
export function problemBars({ activeMonths, riskWindows }: Problem, today: ISODate): YearBar[] {
  const inYear = (dates: readonly [string, string]) => yearlyWindow(dates, yearOf(today));
  const about: YearBar = {
    label: 'Look out for it',
    when: monthWords(activeMonths),
    look: 'harvest',
    windows: spellsOf(activeMonths).map((spell) => inYear(datesOf(spell))),
  };
  if (!riskWindows) return [about];
  const covered: YearBar = {
    label: 'Keep it off',
    when: riskWindows.map(seasonWords).join(' and '),
    look: 'outdoors',
    windows: riskWindows.map(inYear),
  };
  return [about, covered];
}

export interface Victim {
  crop: Crop;
  /** How much it does to this crop, or nothing when that is not known. */
  harm: string;
}

/** The crops that get it, those that it harms most first. */
export function victimsOf(problem: Problem, crops: readonly Crop[]): Victim[] {
  return crops
    .flatMap((crop) => {
      const known = crop.problems.find(({ problemId }) => problemId === problem.id);
      return known || affectsCrop(problem, crop) ? [{ crop, severity: known?.severity }] : [];
    })
    .sort(
      (a, b) =>
        (b.severity ?? 0) - (a.severity ?? 0) || a.crop.name.localeCompare(b.crop.name, 'en'),
    )
    .map(({ crop, severity }) => ({ crop, harm: severity ? `${HARM[severity]}.` : '' }));
}

export interface Outbreak {
  bed: Bed;
  /** The last time that it was seen there. */
  seen: ISODate;
  /** What it affects stays out of the bed until this year, if it lives on in the soil. */
  avoidUntilYear?: number;
}

/** The beds that have had it, the latest first. */
export function outbreaksOf(problem: Problem, records: Records): Outbreak[] {
  const bedOf = new Map(records.plantings.map((row) => [row.id, row.bedId]));
  const { plantings, problemLogs, crop } = records;
  const context = { plantings, problemLogs, crops: crop, problems: problemById };
  return records.beds
    .flatMap((bed): Outbreak[] => {
      const seen = records.problemLogs
        .filter((log) => log.problemId === problem.id)
        .filter((log) => (log.bedId ?? bedOf.get(log.plantingId ?? '')) === bed.id)
        .map((log) => log.date)
        .sort()
        .at(-1);
      if (!seen) return [];
      const inSoil = soilDiseases(bed.id, context).find((d) => d.problemId === problem.id);
      return [{ bed, seen, ...(inSoil && { avoidUntilYear: inSoil.avoidUntilYear }) }];
    })
    .sort((a, b) => b.seen.localeCompare(a.seen));
}

/** 'Last seen in July 2026. Keep what it affects out of this bed until 2034.' */
export function outbreakWords({ seen, avoidUntilYear }: Outbreak, today: ISODate): string {
  const last = `Last seen in ${MONTHS[monthOf(seen) - 1]} ${yearOf(seen)}.`;
  if (!avoidUntilYear || avoidUntilYear <= yearOf(today)) return last;
  return `${last} Keep what it affects out of this bed until ${avoidUntilYear}.`;
}
