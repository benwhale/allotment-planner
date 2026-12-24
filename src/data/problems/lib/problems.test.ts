import { describe, expect, it } from 'vitest';
import { type Problem, ProblemSchema, RotationGroupSchema } from '../../../domain/types';
import { builtInCrops } from '../../crops';
import { affectsCrop, builtInProblems, problemById, problemFiles, problemsOf } from '..';

const problemsIn = (check: (p: Problem) => (string | false | undefined)[]) =>
  builtInProblems.flatMap((p) =>
    check(p)
      .filter((x): x is string => Boolean(x))
      .map((x) => `${p.id}: ${x}`),
  );

/** The months that a run of days touches, which may cross the new year. */
function monthsOf([from, to]: readonly [string, string]): number[] {
  const [first, last] = [Number(from.slice(0, 2)), Number(to.slice(0, 2))];
  const count = from <= to ? last - first + 1 : 12 - first + 1 + last;
  return Array.from({ length: count }, (_, i) => ((first - 1 + i) % 12) + 1);
}

describe('problem library', () => {
  it('fits the schema, in a file named after the problem', () => {
    const bad = Object.entries(problemFiles).flatMap(([path, problem]) => {
      const parsed = ProblemSchema.safeParse(problem);
      const issues = parsed.success
        ? []
        : parsed.error.issues.map((i) => `${path}: ${i.path.join('.')} ${i.message}`);
      return path === `./${problem.id}.ts` ? issues : [...issues, `${path}: holds ${problem.id}`];
    });
    expect(bad).toEqual([]);
    expect(new Set(builtInProblems.map((p) => p.name)).size).toBe(builtInProblems.length);
  });

  it('has every problem that a crop names, and agrees that the crop gets it', () => {
    const bad = builtInCrops.flatMap((crop) =>
      crop.problems.flatMap(({ problemId }) => {
        const problem = problemById(problemId);
        if (!problem) return [`${crop.id} names ${problemId}, which is not in the library`];
        return affectsCrop(problem, crop)
          ? []
          : [`${problemId} does not say it affects ${crop.id}`];
      }),
    );
    expect(bad).toEqual([]);
  });

  it('affects crops and rotation groups that exist, each named once', () => {
    const known = new Set<string>([
      ...RotationGroupSchema.options,
      ...builtInCrops.map((c) => c.id),
    ]);
    expect(
      problemsIn((p) => [
        p.affects.length === 0 && 'affects nothing',
        new Set(p.affects).size < p.affects.length && 'names a crop twice',
        ...p.affects.map((ref) => !known.has(ref) && `affects ${ref}`),
      ]),
    ).toEqual([]);
  });

  it('is active in every month that needs cover', () => {
    expect(
      problemsIn((p) => [
        p.activeMonths.length === 0 && 'is never active',
        ...(p.riskWindows ?? [])
          .flatMap(monthsOf)
          .map((m) => !p.activeMonths.includes(m) && `needs cover in month ${m} but is not active`),
      ]),
    ).toEqual([]);
  });

  it('keeps crops out of a bed for as long as the soil carries it', () => {
    const years = (id: string) => problemById(id)?.soilPersistenceYears;
    expect(years('clubroot')).toBe(20);
    expect(years('onion-white-rot')).toBe(15);
    expect(years('potato-cyst-nematode')).toBe(10);
    expect(years('late-blight')).toBe(4);
    expect(years('pigeons')).toBeUndefined();
  });

  it('says what to look for, what to do and how to avoid it, with a source', () => {
    expect(
      problemsIn((p) => [
        p.prevention.length === 0 && 'has no way to avoid it',
        p.sources.length === 0 && 'has no source',
        ...p.sources.map((s) => !s.startsWith('https://') && `bad source ${s}`),
        ...[p.signs, p.whatToDo, ...p.prevention].map(
          (text) => !/^[A-Z].*\.$/.test(text) && `is not a sentence: ${text}`,
        ),
        // Read standing up on a phone, so each part stays short.
        ...[p.signs, p.whatToDo].map((t) => t.length > 260 && `${t.length} letters: ${t}`),
        ...p.prevention.map((t) => t.length > 150 && `${t.length} letters: ${t}`),
      ]),
    ).toEqual([]);
  });

  it('writes plain copy', () => {
    expect(
      problemsIn((p) => [
        /[—–;!]| - /.test([p.name, p.signs, p.whatToDo, ...p.prevention].join(' ')) &&
          'uses a dash, a semicolon or an exclamation mark',
      ]),
    ).toEqual([]);
  });

  it('lists what a crop gets, worst first', () => {
    const potato = builtInCrops.find((c) => c.id === 'potato-maincrop');
    const found = problemsOf(potato ?? { problems: [] });
    expect(found[0]?.problem.id).toBe('late-blight');
    expect(found.map((f) => f.severity)).toEqual(
      found
        .map((f) => f.severity)
        .sort()
        .reverse(),
    );
    expect(problemsOf({ problems: [{ problemId: 'made-up', severity: 3 }] })).toEqual([]);
  });
});
