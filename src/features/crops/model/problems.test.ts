import { describe, expect, it } from 'vitest';
import { builtInCatalogue, builtInCrops } from '@/data/crops';
import { builtInProblems, problemById, problemsOf } from '@/data/problems';
import type { Records } from '@/domain/grow-list/beds';
import type { Crop, Planting, Problem, ProblemLog } from '@/domain/types';
import { testBed } from '@/test/growing';
import { yearSpans } from '@/ui/YearChart';
import { harmWords, outbreaksOf, outbreakWords, problemBars, victimsOf } from './problems';

const today = '2027-02-20';
const crop = (id: string) => builtInCatalogue.crop(id) as Crop;
const problem = (id: string) => problemById(id) as Problem;

describe('what a problem does to a crop', () => {
  it('says how bad it is, and when', () => {
    const said = problemsOf(crop('leek')).map((p) => `${p.problem.name}: ${harmWords(p)}`);
    expect(said).toContain('Leek rust: Can spoil some of the crop. July to November.');
    expect(said).toContain(
      'Allium leaf miner: Can ruin the crop. March to June, and September to November.',
    );
  });

  it('names the crops that it harms most first', () => {
    const victims = victimsOf(problem('clubroot'), builtInCrops);
    expect(victims[0]?.harm).toBe('Can ruin the crop.');
    const harms = ['Can ruin the crop.', 'Can spoil some of the crop.', 'Rarely serious.', ''];
    const order = victims.map(({ harm }) => harms.indexOf(harm));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(victims.map(({ crop }) => crop.id)).toEqual(
      expect.arrayContaining(['calabrese', 'swede', 'radish']),
    );
    expect(victims.map(({ crop }) => crop.id)).not.toContain('leek');
  });

  it('counts a crop of the user’s own by its family', () => {
    const own: Crop = { ...crop('kale'), id: 'own-kale', name: 'My kale', problems: [] };
    const [victim] = victimsOf(problem('clubroot'), [own]);
    expect(victim).toEqual({ crop: own, harm: '' });
  });
});

describe('the year of a problem', () => {
  it('has the months to look out for it, and the dates to keep it off', () => {
    const bars = problemBars(problem('leek-moth'), today);
    expect(bars[0]).toMatchObject({ label: 'Look out for it', when: 'April to October' });
    expect(bars[0]?.windows).toEqual([{ from: '2027-04-01', to: '2027-10-31' }]);
    expect(bars[1]).toMatchObject({ label: 'Keep it off', when: 'mid Apr to late Oct' });
  });

  it('runs over the new year', () => {
    const [about] = problemBars(problem('winter-moth'), today);
    expect(about?.windows).toEqual([{ from: '2027-10-01', to: '2028-06-30' }]);
  });

  it('fits on the chart, for every problem', () => {
    for (const each of builtInProblems) {
      for (const { when, windows } of problemBars(each, today)) {
        expect(when, each.id).toMatch(/^[A-Za-z0-9 ,]+$/);
        expect(windows.length, each.id).toBeGreaterThan(0);
        for (const [start, end] of windows.flatMap(yearSpans)) {
          expect(end, each.id).toBeGreaterThan(start);
        }
      }
    }
  });
});

describe('the beds that have had it', () => {
  let count = 0;
  const meta = () => ({
    id: `row-${++count}`,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    rev: 1,
  });
  const log = (over: Partial<ProblemLog>): ProblemLog => ({
    ...meta(),
    problemId: 'clubroot',
    title: 'Clubroot',
    date: '2026-07-10',
    severity: 2,
    photoIds: [],
    ...over,
  });
  const kale: Planting = {
    ...meta(),
    plotId: 'plot',
    bedId: 'bed-2',
    cropId: 'kale',
    methodId: 'indoor-sow',
    layout: 'rows',
    seasonYear: 2026,
    plan: {},
    actual: {},
    seed: 1,
  };
  const records = (problemLogs: ProblemLog[]): Records => ({
    beds: [testBed('bed-1', { name: 'Bed 1' }), testBed('bed-2', { name: 'Bed 2' })],
    plantings: [kale],
    harvests: [],
    amendments: [],
    problemLogs,
    crop: builtInCatalogue.crop,
    variety: builtInCatalogue.variety,
  });

  it('are found by the bed or by what grew there, the latest first', () => {
    const found = outbreaksOf(
      problem('clubroot'),
      records([
        log({ bedId: 'bed-1', date: '2025-08-01' }),
        log({ plantingId: kale.id, date: '2026-07-10' }),
        log({ plantingId: kale.id, date: '2026-06-02' }),
        log({ problemId: 'cabbage-whitefly', bedId: 'bed-1', date: '2026-09-01' }),
      ]),
    );
    expect(found.map(({ bed, seen }) => [bed.name, seen])).toEqual([
      ['Bed 2', '2026-07-10'],
      ['Bed 1', '2025-08-01'],
    ]);
    // It lives on in the soil, so the bed is out of use for years.
    expect(found.every(({ avoidUntilYear }) => (avoidUntilYear ?? 0) > 2030)).toBe(true);
  });

  it('are only out of use for what lives on in the soil', () => {
    const rust = log({ problemId: 'leek-rust', bedId: 'bed-1' });
    const [found] = outbreaksOf(problem('leek-rust'), records([rust]));
    expect(found?.avoidUntilYear).toBeUndefined();
    expect(found && outbreakWords(found, today)).toBe('Last seen in July 2026.');
  });

  it('say how long to wait', () => {
    const outbreak = { bed: testBed('bed-1'), seen: '2026-07-10', avoidUntilYear: 2034 };
    expect(outbreakWords(outbreak, today)).toBe(
      'Last seen in July 2026. Keep what it affects out of this bed until 2034.',
    );
    expect(outbreakWords(outbreak, '2034-03-01')).toBe('Last seen in July 2026.');
  });
});
