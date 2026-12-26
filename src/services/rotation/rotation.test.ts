import { describe, expect, it } from 'vitest';
import { problemById } from '@/data/problems';
import {
  bedHistory,
  diseaseWords,
  groupsToWait,
  nounList,
  recordStart,
  seasonAfter,
  waitingWords,
  yearRows,
} from '@/domain/rotation';
import type { Planting } from '@/domain/types';
import { testBed, testCrops, testPlanting, testProblemLog, testRotation } from '@/test/growing';
import { rotationOf } from '.';

const bed = testBed('Bed 3');
const context = (...plantings: Planting[]) => testRotation(plantings);
const inYear = (cropId: string, year: number) =>
  testPlanting(bed.id, cropId, year, {
    actual: { sowDirect: `${year}-04-10`, clear: `${year}-09-10` },
  });
const historyOf = (...plantings: Planting[]) => bedHistory(bed.id, context(...plantings), 2027);

describe('the years of a bed', () => {
  it('run from the first one on record to this one, with the gaps in them', () => {
    const rows = yearRows(historyOf(inYear('carrot', 2025), inYear('potato', 2023)), 2026);
    expect(rows.map(({ year, groups }) => [year, groups.map((g) => g.group)])).toEqual([
      [2026, []],
      [2025, ['umbellifer']],
      [2024, []],
      [2023, ['solanaceae']],
    ]);
  });

  it('are the last five, and next year once something is planned for it', () => {
    const rows = yearRows(historyOf(inYear('carrot', 2019), inYear('leek', 2027)), 2026);
    expect(rows.map((r) => r.year)).toEqual([2027, 2026, 2025, 2024, 2023, 2022]);
  });

  it('are none when nothing is known', () => {
    expect(yearRows([], 2026)).toEqual([]);
  });

  it('have a record from the first with a crop in it, which a plan for next year is not', () => {
    const start = (...rows: Planting[]) => recordStart(yearRows(historyOf(...rows), 2026), 2026);
    expect(start(inYear('carrot', 2025), inYear('leek', 2027))).toBe(2025);
    expect(start(inYear('leek', 2027))).toBeUndefined();
  });

  it('put two crops of a family under one letter', () => {
    const [row] = yearRows(historyOf(inYear('onion', 2026), inYear('leek', 2026)), 2026);
    expect(row?.groups).toHaveLength(1);
    expect(row?.groups[0]?.crops.map((c) => c.cropId)).toEqual(['onion', 'leek']);
  });
});

describe('what to leave out for now', () => {
  const history = historyOf(
    inYear('carrot', 2026),
    inYear('potato', 2025),
    inYear('broad-bean', 2025),
    inYear('leek', 2024),
    inYear('lettuce', 2026),
  );
  const [carrots, potatoes, leeks, beans] = [
    { group: 'umbellifer', backIn: 2029 },
    { group: 'solanaceae', backIn: 2028 },
    { group: 'allium', backIn: 2027 },
    { group: 'legume', backIn: 2027 },
  ];

  it('is every family that has not been away for long enough', () => {
    expect(groupsToWait(history, '2026-06-15')).toEqual([
      { ...carrots, hereIn: 2026 },
      potatoes,
      leeks,
      beans,
    ]);
  });

  it('goes by the next season once it is too late to plant for this one', () => {
    expect(groupsToWait(history, '2026-08-31')).toHaveLength(4);
    expect(groupsToWait(history, '2026-09-01')).toEqual([carrots, potatoes]);
  });

  it('is the same after New Year, while that season is planned and sown', () => {
    for (const day of ['2026-12-31', '2027-01-01', '2027-03-15', '2027-08-31']) {
      expect(groupsToWait(history, day), day).toEqual([carrots, potatoes]);
    }
  });

  it('leaves out a family that had only a small patch, such as some parsley', () => {
    const patch = { type: 'rect', x: 260, y: 0, w: 40, h: 120 } as const;
    const rows = [{ ...inYear('carrot', 2026), region: patch }, inYear('potato', 2026)];
    const ctx = testRotation(rows, { beds: [bed] });
    expect(groupsToWait(bedHistory(bed.id, ctx, 2027), '2026-12-25')).toEqual([
      { group: 'solanaceae', backIn: 2029 },
    ]);
  });

  it('does not count what is only planned, which is judged by itself', () => {
    const early = inYear('potato', 2025);
    const main = testPlanting(bed.id, 'potato', 2026, {
      plan: { plantOut: { from: '2026-04-10', to: '2026-04-30' } },
    });
    const on = (today: string, been: Planting[], toCome: Planting[]) =>
      rotationOf(bed.id, { been, toCome }, testRotation([], { today }));

    // Due today, and not in yet.
    const due = on('2026-04-15', [early], [main]);
    expect(due.waiting).toEqual([{ group: 'solanaceae', backIn: 2028 }]);
    expect(due.tooSoon).toMatchObject([{ planting: main, lastYear: 2025 }]);
    expect(due.rows.map((r) => [r.year, r.groups.length])).toEqual([
      [2026, 1],
      [2025, 1],
    ]);

    const planted = { ...main, actual: { plantOut: '2026-04-15' } };
    const after = on('2026-04-16', [early, planted], []);
    expect(after.waiting).toEqual([{ group: 'solanaceae', backIn: 2029, hereIn: 2026 }]);
    expect(after.tooSoon).toEqual([]);
  });

  it('does not speak against the next of several sowings', () => {
    const sowing = (from: string, over: Partial<Planting> = {}) =>
      testPlanting(bed.id, 'carrot', 2026, { plan: { sowDirect: { from, to: from } }, ...over });
    const sown = sowing('2026-05-05', { actual: { sowDirect: '2026-05-05' } });
    const next = sowing('2026-06-01');
    const on = (been: Planting[], toCome: Planting[]) =>
      rotationOf(bed.id, { been, toCome }, testRotation([], { today: '2026-05-06' })).waiting;
    const carrots = [{ group: 'umbellifer', backIn: 2029, hereIn: 2026 }];
    expect(on([sown], [next])).toEqual([]);
    expect(on([sown], [])).toEqual(carrots);
    // One for a year when they can be back does not contradict it.
    const later = testPlanting(bed.id, 'carrot', 2029, {
      plan: { sowDirect: { from: '2029-05-05', to: '2029-05-05' } },
    });
    expect(on([sown], [later])).toEqual(carrots);
    // One that comes too soon is spoken against.
    const soon = testPlanting(bed.id, 'carrot', 2027, {
      plan: { sowDirect: { from: '2027-05-05', to: '2027-05-05' } },
    });
    expect(on([sown], [soon])).toEqual(carrots);
  });

  it('is said as a wish, and does not turn away company for what is here now', () => {
    expect(waitingWords([])).toEqual([]);
    expect(
      waitingWords([
        { group: 'solanaceae', backIn: 2029 },
        { group: 'legume', backIn: 2029, hereIn: 2027 },
      ]),
    ).toEqual([
      'If you have the choice, grow these in another bed for now: the potato family until 2029.',
      'This bed has peas and beans in 2027. More of them can go beside those, and after that another bed is better for them until 2029.',
    ]);
  });

  it('says nothing about a plan where nothing has grown', () => {
    const carrots = testPlanting(bed.id, 'carrot', 2026, {
      plan: { sowDirect: { from: '2026-05-05', to: '2026-05-19' } },
    });
    const { waiting, tooSoon } = rotationOf(
      bed.id,
      { been: [], toCome: [carrots] },
      testRotation([], { today: '2026-05-05' }),
    );
    expect([waiting, tooSoon]).toEqual([[], []]);
  });
});

describe('a disease in the soil', () => {
  const logged = (problemId: string, today: string) => {
    const problemLogs = [testProblemLog('2026-07-01', problemId, { bedId: bed.id })];
    const cabbages = inYear('cabbage', 2026);
    const ctx = testRotation([], { today, problemLogs, problems: problemById });
    const { diseases, waiting } = rotationOf(bed.id, { been: [cabbages], toCome: [] }, ctx);
    const words = diseases.map((d) => diseaseWords(d, seasonAfter(today), testCrops));
    return { words, waiting: waiting.map(({ group }) => group) };
  };

  it('is strict, and says so in place of the wish for another bed', () => {
    expect(logged('clubroot', '2026-12-26')).toEqual({
      words: [
        'found here in 2026. Keep brassicas out until 2033. It can stay in the soil until 2046.',
      ],
      waiting: [],
    });
  });

  it('is milder once the worst is over, and forgotten in the end', () => {
    expect(logged('clubroot', '2034-03-01').words).toEqual([
      'found here in 2026. It can stay in the soil until 2046, so another bed is safer for brassicas.',
    ]);
    expect(logged('clubroot', '2046-03-01').words).toEqual([]);
  });

  it('leaves the wish as it is for families that it does not catch', () => {
    expect(logged('onion-white-rot', '2026-12-26').waiting).toEqual(['brassica']);
  });
});

it('names crops as they read in a sentence, each once', () => {
  const names = ['Carrot', 'Lettuce, hearting', 'Carrot'].map((name) => ({ name }));
  expect(nounList(names)).toBe('carrots and hearting lettuce');
});
