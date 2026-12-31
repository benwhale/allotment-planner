import { expect, it } from 'vitest';
import type { ConditionAdvice } from '@/domain/condition';
import { aBed, aPlot, testDb } from '@/test/db';
import { logForBeds } from './log-several';
import { adviceByBeds } from './several';

it('says once what is the same for several beds, and apart what is not', () => {
  const limed = (until: string): ConditionAdvice => ({
    rule: 'lime-and-manure',
    level: 'caution',
    title: 'Keep lime and manure apart',
    reasons: [],
    until,
  });
  const found = adviceByBeds([
    { bed: { id: 'a' }, advice: [limed('2027-05-01')] },
    { bed: { id: 'b' }, advice: [] },
    { bed: { id: 'c' }, advice: [limed('2027-05-01')] },
    { bed: { id: 'd' }, advice: [limed('2027-06-01')] },
  ]);
  expect(found.map(({ beds }) => beds.map(({ id }) => id))).toEqual([['a', 'c'], ['d']]);
});

it('mulches several beds in one step, and takes it back in one', async () => {
  const on = testDb();
  const plot = (await on.repo.add('plots', aPlot())).result;
  const ids: string[] = [];
  for (let n = 0; n < 3; n += 1) ids.push((await on.repo.add('beds', aBed(plot.id))).result.id);
  const some = ids.slice(0, 2);
  const mulches = async () =>
    Promise.all(ids.map(async (id) => (await on.db.beds.get(id))?.mulch ?? 'none'));
  const entry = { kind: 'mulch', mulch: 'straw', date: '2027-05-04' } as const;
  const step = await logForBeds('Mulched', some, entry, on);
  expect(await mulches()).toEqual(['straw', 'straw', 'none']);
  await on.repo.undo({ historyId: step ?? -1 });
  expect(await mulches()).toEqual(['none', 'none', 'none']);
});
