import { describe, expect, it } from 'vitest';
import { builtInCatalogue as library } from '@/data/crops';
import { builtInProblems, problemById } from '@/data/problems';
import { totalWords } from '@/domain/results';
import { aBed, aRow, aTree } from '@/domain/tasks/test-plot';
import type { Harvest, Note, Planting, ProblemLog } from '@/domain/types';
import { harvestTotals, harvestYears } from './amounts';
import { entriesOf, isAt, type JournalRecords } from './entries';
import { likelyNow, searchProblems, soilWords } from './problems';

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
const crop = (id: string) => {
  const found = library.crop(id);
  if (!found) throw new Error(id);
  return found;
};
const leeks = aRow({
  id: 'leeks',
  plotId: 'plot',
  bedId: '1',
  cropId: 'leek',
  methodId: 'indoor-sow',
  layout: 'rows',
  plan: {},
  actual: { sowIndoors: '2027-03-20', plantOut: '2027-06-10' },
  seed: 1,
  seasonYear: 2027,
} as Planting);
const harvest = (id: string, date: string, quantity: Harvest['quantity'], over = {}): Harvest => ({
  ...meta,
  id,
  plantingId: 'leeks',
  date,
  quantity,
  ...over,
});
const journal = (over: Partial<JournalRecords> = {}): JournalRecords => ({
  library,
  beds: [aBed('1'), aBed('2')],
  trees: [aTree('apple')],
  plantings: [leeks],
  harvests: [],
  amendments: [],
  problemLogs: [],
  notes: [],
  ...over,
});

describe('entriesOf', () => {
  const rust: ProblemLog = {
    ...meta,
    id: 'rust',
    plantingId: 'leeks',
    date: '2027-08-01',
    problemId: 'leek-rust',
    title: 'Leek rust',
    severity: 2,
    notes: 'Outer leaves',
    photoIds: ['p'],
  };
  const note: Note = {
    ...meta,
    id: 'n',
    date: '2027-08-01',
    text: 'Looks well',
    treeId: 'apple',
    createdAt: 5,
  };
  const all = entriesOf(
    journal({
      harvests: [harvest('h', '2027-10-02', { kind: 'count', n: 5 }, { final: true })],
      problemLogs: [rust],
      notes: [note],
      amendments: [{ ...meta, id: 'a', bedId: '2', date: '2027-02-01', kind: 'compost' }],
    }),
  );

  it('tells all of it in order, the latest first, and says where', () => {
    expect(all.map(({ date, title, detail }) => [date, title, detail])).toEqual([
      ['2027-10-02', 'Picked leeks', '5. Bed 1. The last of them.'],
      ['2027-08-01', 'Note on Apple tree', 'Looks well'],
      ['2027-08-01', 'Leek rust on the leeks', 'Some. Bed 1. Outer leaves.'],
      ['2027-06-10', 'Leeks planted out', 'Bed 1.'],
      ['2027-03-20', 'Leeks sown indoors', 'Bed 1.'],
      ['2027-02-01', expect.any(String), 'Bed 2.'],
    ]);
  });

  it('knows the bed of what is only on record for its plants', () => {
    const at = (place: Parameters<typeof isAt>[1]) =>
      all.filter((entry) => isAt(entry, place)).map(({ id }) => id);
    expect(at({ bedId: '1' })).toEqual(['h', 'rust', 'leeks', 'leeks']);
    expect(at({ bedId: '2' })).toEqual(['a']);
    expect(at({ treeId: 'apple' })).toEqual(['n']);
  });
});

describe('what is only known roughly, and what failed', () => {
  const ended = (over: Partial<Planting>) =>
    entriesOf(journal({ plantings: [{ ...leeks, actual: { clear: '2027-07-15' }, ...over }] }))[0];

  it('says that a crop failed, and why, and not that it was cleared', () => {
    const failedWhy = { cause: 'disease', problemId: 'leek-rust', note: 'All of them' } as const;
    const entry = ended({ failed: true, failedWhy, about: { clear: '2027-07-15' } });
    expect(entry).toMatchObject({ title: 'Leeks failed', isRough: true });
    expect(entry?.detail).toBe('Leek rust. All of them. Bed 1.');
    expect(ended({ failed: true })?.detail).toBe('Bed 1.');
    expect(ended({})?.title).toBe('Leeks cleared');
  });

  it('marks a day as rough only while it is the one that was guessed', () => {
    expect(ended({ about: { clear: '2027-07-05' } })).not.toHaveProperty('isRough');
    const amendments = [
      { ...meta, id: 'a', bedId: '2', date: '2027-02-05', kind: 'compost', about: true } as const,
    ];
    expect(entriesOf(journal({ plantings: [], amendments }))[0]).toMatchObject({ isRough: true });
  });
});

describe('harvest totals', () => {
  const harvests = [
    harvest('a', '2027-09-01', { kind: 'g', g: 700 }),
    harvest('b', '2027-09-08', { kind: 'g', g: 650 }),
    harvest('c', '2027-09-15', { kind: 'rough', size: 'trug' }),
    harvest('d', '2027-09-16', { kind: 'rough', size: 'trug' }),
    harvest('e', '2026-09-16', { kind: 'count', n: 3 }),
    harvest(
      'f',
      '2027-09-20',
      { kind: 'rough', size: 'bowl' },
      { plantingId: undefined, treeId: 'apple' },
    ),
  ];

  it('adds up what can be added, by crop and year, from beds and trees', () => {
    const totals = harvestTotals(harvests, 2027, journal());
    expect(totals.map(({ crop, times, amount }) => [crop.id, times, totalWords(amount)])).toEqual([
      ['leek', 4, '2 trugs and 1.4 kg'],
      ['apple', 1, '1 bowl'],
    ]);
    const [before] = harvestTotals(harvests, 2026, journal());
    expect(before && totalWords(before.amount)).toBe('3 picked');
  });

  it('still counts what came from beds, crops and trees that were removed', () => {
    const gone = journal({
      beds: [],
      trees: [],
      plantings: [],
      harvests,
      removed: { beds: [aBed('1')], trees: [aTree('apple')], plantings: [leeks] },
    });
    expect(harvestTotals(harvests, 2027, gone).map(({ crop }) => crop.id)).toEqual([
      'leek',
      'apple',
    ]);
    const [apples, leek] = entriesOf(gone);
    expect([apples?.title, leek?.title]).toEqual(['Picked apples', 'Picked leeks']);
    expect(leek?.detail).toContain('Bed 1');
    // The planting itself is off the record.
    expect(entriesOf(gone).every(({ kind }) => kind === 'harvest')).toBe(true);
  });

  it('lists the years with harvests, and this one', () => {
    expect(harvestYears(harvests, 2028)).toEqual([2028, 2027, 2026]);
  });
});

describe('problems', () => {
  it('offers what the crops there get at this time of the year, the worst first', () => {
    const names = likelyNow(builtInProblems, [crop('potato-maincrop')], '2027-07-20').map(
      (p) => p.id,
    );
    expect(names).toContain('late-blight');
    expect(names).not.toContain('clubroot');
    expect(names.length).toBeLessThanOrEqual(6);
    const winter = likelyNow(builtInProblems, [crop('potato-maincrop')], '2027-01-20');
    expect(winter.map((p) => p.id)).not.toContain('late-blight');
    expect(likelyNow(builtInProblems, [], '2027-07-20')).toEqual([]);
  });

  it('finds by name first, and then by the signs', () => {
    expect(searchProblems(builtInProblems, 'blight')[0]?.name.toLowerCase()).toContain('blight');
    expect(searchProblems(builtInProblems, 'white fluff').map((p) => p.id)).toContain(
      'late-blight',
    );
    expect(searchProblems(builtInProblems, '  ')).toEqual([]);
  });

  it('says how long a bed is out of use, as the rotation does', () => {
    const clubroot = problemById('clubroot');
    const caterpillars = problemById('cabbage-caterpillars');
    if (!clubroot || !caterpillars) throw new Error('Gone from the library');
    expect(soilWords(clubroot, '2027-07-20')).toMatch(/until 2034\.$/);
    expect(soilWords(caterpillars, '2027-07-20')).toBe('');
  });
});
