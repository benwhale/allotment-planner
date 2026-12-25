/** Which problems to offer first, and what logging one means for the bed. */
import { monthOf } from '@/domain/dates';
import { affectsCrop } from '@/domain/problems';
import { soilDiseases } from '@/domain/rotation';
import type { Crop, ISODate, Problem, ProblemLog } from '@/domain/types';

/** How badly a crop gets a problem, from 0 for not at all. A crop of the user's own may not say. */
export const harmOf = (problem: Problem, crop: Crop): number =>
  crop.problems.find(({ problemId }) => problemId === problem.id)?.severity ??
  (affectsCrop(problem, crop) ? 1 : 0);

const MOST_LIKELY = 6;

/** Problems of what grows there that are about in this month, the worst first. */
export function likelyNow(
  problems: readonly Problem[],
  crops: readonly Crop[],
  today: ISODate,
): Problem[] {
  return problems
    .filter(({ activeMonths }) => activeMonths.includes(monthOf(today)))
    .map((problem) => ({
      problem,
      harm: Math.max(0, ...crops.map((crop) => harmOf(problem, crop))),
    }))
    .filter(({ harm }) => harm > 0)
    .sort((a, b) => b.harm - a.harm || a.problem.name.localeCompare(b.problem.name, 'en'))
    .slice(0, MOST_LIKELY)
    .map(({ problem }) => problem);
}

/** By name, and then by what it looks like. */
export function searchProblems(problems: readonly Problem[], query: string): Problem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const has = (text: string) => words.every((word) => text.toLowerCase().includes(word));
  const byName = problems.filter(({ name }) => has(name));
  const bySigns = problems.filter((p) => !byName.includes(p) && has(`${p.name} ${p.signs}`));
  return [...byName, ...bySigns].slice(0, 12);
}

/** 'It lives on in the soil. Keep what it affects out of this bed until 2034.' Empty if not so. */
export function soilWords(problem: Problem, date: ISODate): string {
  const log: ProblemLog = {
    id: 'new',
    bedId: 'here',
    date,
    problemId: problem.id,
    title: problem.name,
    severity: 1,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    rev: 1,
  };
  const [disease] = soilDiseases('here', {
    plantings: [],
    crops: () => undefined,
    problemLogs: [log],
    problems: () => problem,
  });
  if (!disease) return '';
  return `It lives on in the soil. Keep what it affects out of this bed until ${disease.avoidUntilYear}.`;
}
