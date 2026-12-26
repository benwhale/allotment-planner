import { describe, expect, it } from 'vitest';
import { problemById } from '@/data/problems';
import type { RotationContext } from '@/domain/rotation';
import type { Bed, Planting } from '@/domain/types';
import { rotationOf } from '@/services/rotation';
import { testBed, testCrops, testPlanting, testProblemLog, testRotation } from '@/test/growing';
import { plotRotation } from './model';
import { apartWords, familyWords, limitWords, lineWords } from './words';

const mustProblem = (id: string) => {
  const problem = problemById(id);
  if (!problem) throw new Error(id);
  return problem;
};
const WINTER = '2026-12-26';
const [one, two, three] = [testBed('Bed 1'), testBed('Bed 2'), testBed('Bed 3')];
const grew = (cropId: string, bed: Bed, year: number, over: Partial<Planting> = {}) =>
  testPlanting(bed.id, cropId, year, {
    actual: { sowDirect: `${year}-04-10`, clear: `${year}-09-10` },
    ...over,
  });
const planned = (cropId: string, bed: Bed, year: number) =>
  testPlanting(bed.id, cropId, year, {
    plan: { sowDirect: { from: `${year}-04-10`, to: `${year}-04-30` } },
  });
const patch = { region: { type: 'rect', x: 0, y: 0, w: 40, h: 120 } } as const;

function plot(
  beds: Bed[],
  { been = [], toCome = [] }: { been?: Planting[]; toCome?: Planting[] },
  over: Partial<RotationContext> = {},
) {
  const ctx = testRotation([], { today: WINTER, beds, problems: problemById, ...over });
  const inBed = (list: Planting[], bed: Bed) => list.filter((p) => p.bedId === bed.id);
  const rotations = new Map(
    beds.map((bed) => [
      bed.id,
      rotationOf(bed.id, { been: inBed(been, bed), toCome: inBed(toCome, bed) }, ctx),
    ]),
  );
  return plotRotation({ beds, trees: [{ x: 1100, y: 60 }], rotations, today: ctx.today });
}
const family = (made: ReturnType<typeof plot>, group: string) => {
  const found = made.families.find((f) => f.group === group);
  if (!found) throw new Error(group);
  return familyWords(found, made.season, (id) => problemById(id)?.name);
};

describe('the table', () => {
  it('runs from the first season on record to the one to plan for, five at most', () => {
    expect(plot([one], {}).years).toEqual([2027]);
    expect(plot([one, two], { been: [grew('potato', two, 2025)] }).years).toEqual([
      2025, 2026, 2027,
    ]);
    expect(plot([one], { been: [grew('potato', one, 2019)] }).years).toEqual([
      2023, 2024, 2025, 2026, 2027,
    ]);
    const inSpring = plot([one], { toCome: [planned('leek', one, 2028)] }, { today: '2027-04-01' });
    expect(inSpring.years).toEqual([2027, 2028]);
  });

  it('tells a main crop from a small patch, and flags what comes back too soon', () => {
    const made = plot([one], {
      been: [grew('potato', one, 2026), grew('parsnip', one, 2026, patch)],
      toCome: [planned('tomato', one, 2027), planned('carrot', one, 2027)],
    });
    const [line] = made.lines;
    expect(
      line?.seasons.map(({ year, marks }) => [
        year,
        marks.map((m) => [m.group, m.isMain, m.isTooSoon]),
      ]),
    ).toEqual([
      [
        2026,
        [
          ['solanaceae', true, false],
          ['umbellifer', false, false],
        ],
      ],
      [
        2027,
        [
          ['solanaceae', true, true],
          ['umbellifer', true, false],
        ],
      ],
    ]);
    expect(made.repeats).toMatchObject([{ bed: one, lastYear: 2026, level: 'caution' }]);
    expect(line && lineWords(line, testCrops, 2027)).toBe(
      '2026: Potato family, potatoes; Carrot family, parsnips, a small patch. ' +
        '2027: Potato family, tomatoes, sooner than is best; Carrot family, carrots.',
    );
  });

  it('leaves out the beds that take no part, and says what they are for', () => {
    const shape = { type: 'rect', x: 1000, y: 0, w: 300, h: 120 } as const;
    const fruit = testBed('Fruit bed', { use: 'perennial', shape });
    const nursery = testBed('Bed 9', { use: 'nursery' });
    const resting = testBed('Bed 4', { use: 'fallow' });
    const made = plot([one, fruit, nursery, resting], {});
    expect(made.lines.map((l) => l.bed.name)).toEqual(['Bed 1', 'Bed 4']);
    expect(apartWords(made.apart)).toEqual([
      'Fruit bed is for its trees, so it takes no part.',
      'Bed 9 is for seedlings, so it takes no part.',
    ]);
    // It rests, so nothing goes there.
    expect(family(made, 'legume')).toEqual(['Good places: Bed 1.']);
  });
});

describe('which bed suits which family', () => {
  it('goes by the same years as the sheet of the bed', () => {
    const made = plot([one, two, three], {
      been: [grew('potato', one, 2026), grew('tomato', two, 2025)],
      toCome: [planned('potato', three, 2027)],
    });
    expect(family(made, 'solanaceae')).toEqual([
      'In 2027: Bed 3.',
      'Better left for now: Bed 2 until 2028, Bed 1 until 2029.',
    ]);
    expect(family(made, 'legume')).toEqual(['Good in any bed.']);
  });

  it('names the exceptions where most beds are good', () => {
    const beds = ['1', '2', '3', '4', '5', '6'].map((n) => testBed(`Bed ${n}`));
    const been = [grew('potato', one, 2026)];
    expect(family(plot(beds, { been }), 'solanaceae')).toEqual([
      'Better left for now: Bed 1 until 2029.',
      'Good in all the other beds.',
    ]);
    // Not when one of the others rests.
    const resting = testBed('Bed 7', { use: 'fallow' });
    expect(family(plot([...beds, resting], { been }), 'solanaceae')).toEqual([
      'Good places: Bed 2, Bed 3, Bed 4, Bed 5 and Bed 6.',
      'Better left for now: Bed 1 until 2029.',
    ]);
  });

  it('does not turn away a bed that had only a small patch of it', () => {
    const made = plot([one, two], { been: [grew('parsnip', one, 2026, patch)] });
    expect(family(made, 'umbellifer')).toEqual([
      'Good places: Bed 2.',
      'Fine too, after only a small patch: Bed 1.',
    ]);
    const longAgo = plot([one], { been: [grew('parsnip', one, 2023, patch)] });
    expect(family(longAgo, 'umbellifer')).toEqual(['Good places: Bed 1.']);
  });

  it('is strict about a disease that was found, and only for what it catches', () => {
    const problemLogs = [testProblemLog('2026-07-01', 'clubroot', { bedId: one.id })];
    const made = plot([one, two], { been: [grew('cabbage', one, 2026)] }, { problemLogs });
    expect(family(made, 'brassica')).toEqual([
      'Keep brassicas out of Bed 1 until 2033. Clubroot was found there in 2026.',
      'Good places: Bed 2.',
    ]);
    expect(family(made, 'allium')).toEqual(['Good in any bed.']);
  });

  it('offers no bed where a crop still stands that stays for years', () => {
    const rhubarb = testPlanting(one.id, 'rhubarb', 2025, { actual: { plantOut: '2025-03-10' } });
    expect(family(plot([one, two], { been: [rhubarb] }), 'legume')).toEqual([
      'Good places: Bed 2.',
    ]);
  });

  it('still speaks of a disease when the worst is over', () => {
    const problemLogs = [testProblemLog('2026-07-01', 'clubroot', { bedId: one.id })];
    const made = plot([one, two], {}, { problemLogs, today: '2034-03-01' });
    expect(family(made, 'brassica')).toEqual([
      'Another bed than Bed 1 is safer for brassicas until 2046. Clubroot was found there in 2026.',
      'Good places: Bed 2.',
    ]);
  });

  it('waits for the rotation too when that takes longer than the disease', () => {
    const blight = [testProblemLog('2024-08-01', 'late-blight', { bedId: one.id })];
    const been = [grew('potato', one, 2026)];
    const mild = plot([one, two], { been }, { problemLogs: blight });
    expect(family(mild, 'solanaceae')).toEqual([
      'Another bed than Bed 1 is safer for the potato family until 2028. Blight was found there in 2024.',
      'Good places: Bed 2.',
      'Better left for now: Bed 1 until 2029.',
    ]);
    // The sheet of the bed says the same.
    const ctx = testRotation([], { today: WINTER, problemLogs: blight, problems: problemById });
    expect(rotationOf(one.id, { been, toCome: [] }, ctx).waiting).toEqual([
      { group: 'solanaceae', backIn: 2029 },
    ]);
  });

  it('names the crops where a disease does not catch their whole family', () => {
    const smut = { ...mustProblem('clubroot'), id: 'made-up', affects: ['carrot', 'sweetcorn'] };
    const problems = (id: string) => (id === 'made-up' ? smut : undefined);
    const problemLogs = [testProblemLog('2026-07-01', 'made-up', { bedId: one.id })];
    const made = plot([one, two], {}, { problemLogs, problems });
    expect(family(made, 'umbellifer')).toEqual([
      'Keep carrots out of Bed 1 until 2046. A disease was found there in 2026.',
      'Good places: Bed 1 and Bed 2.',
    ]);
    expect(made.others).toMatchObject([{ bed: one, crops: [{ id: 'sweetcorn' }], isStrict: true }]);
  });

  it('names a disease also where the family stands already', () => {
    const problemLogs = [testProblemLog('2026-07-01', 'onion-white-rot', { bedId: one.id })];
    const garlic = testPlanting(one.id, 'garlic', 2027, { actual: { plantOut: '2026-10-20' } });
    const [first, second] = family(plot([one], { been: [garlic] }, { problemLogs }), 'allium');
    expect(first).toMatch(/^Keep the onion family out of Bed 1 until 2041/);
    expect(second).toBe('In 2027: Bed 1.');
  });

  it('counts a crop that is still to come this season as what it will be', () => {
    const mustard = testPlanting(one.id, 'mustard', 2026, {
      plan: {
        sowDirect: { from: '2026-09-05', to: '2026-09-12' },
        clear: { from: '2026-12-10', to: '2026-12-20' },
      },
    });
    const made = plot([one, two], { toCome: [mustard] }, { today: '2026-09-01' });
    expect(family(made, 'brassica')).toEqual([
      'Good places: Bed 2.',
      'Better left for now: Bed 1 until 2029.',
    ]);
  });

  it('counts a bed with a few plants that stay, and says why others are left out', () => {
    const strawberries = (over: Partial<Planting>) =>
      testPlanting(one.id, 'rhubarb', 2025, { actual: { plantOut: '2025-03-10' }, ...over });
    const few = plot([one], { been: [strawberries(patch)] });
    expect(family(few, 'legume')).toEqual(['Good places: Bed 1.']);
    const full = plot([one], { been: [strawberries({})] });
    expect(family(full, 'legume')).toEqual([]);
    const half = { region: { type: 'rect', x: 0, y: 0, w: 150, h: 120 } } as const;
    expect(family(plot([one], { been: [strawberries(half)] }), 'legume')).toEqual([
      'Good places: Bed 1.',
    ]);
    expect(limitWords(full)).toEqual(['Bed 1 is full of crops that stay, so it is not counted.']);
  });

  it('says what the record cannot tell', () => {
    const recent = plot([one, two], { been: [grew('onion', one, 2026)] });
    expect(limitWords(recent)).toEqual([
      'Nothing is written down before 2026, and what grew then could change it.',
      'Nothing at all is written down for Bed 2, so what suits there is a guess.',
    ]);
    // A plan is no record of what grew.
    const plan = { been: [grew('onion', one, 2025)], toCome: [planned('carrot', two, 2027)] };
    expect(limitWords(plot([one, two], plan))).toEqual([
      'Nothing at all is written down for Bed 2, so what suits there is a guess.',
    ]);
    // The longest gap is three years.
    expect(limitWords(plot([one], { been: [grew('onion', one, 2025)] }))).toEqual([]);
  });
});

describe('a plan where a disease is in the soil', () => {
  it('is told apart from a mere repeat', () => {
    const problemLogs = [testProblemLog('2026-07-01', 'clubroot', { bedId: one.id })];
    const made = plot([one], { toCome: [planned('cabbage', one, 2027)] }, { problemLogs });
    expect(made.repeats).toMatchObject([{ level: 'avoid' }]);
    const mark = made.lines[0]?.seasons.at(-1)?.marks[0];
    expect(mark).toMatchObject({ isTooSoon: false, isInfected: true });

    const later = plot(
      [one],
      { toCome: [planned('cabbage', one, 2034)] },
      { problemLogs, today: '2034-03-01' },
    );
    expect(later.repeats).toMatchObject([{ level: 'caution' }]);
    const last = later.lines[0]?.seasons.at(-1)?.marks[0];
    expect(last).toMatchObject({ isTooSoon: false, isInfected: true });
  });
});
