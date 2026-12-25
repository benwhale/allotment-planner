import { describe, expect, it } from 'vitest';
import { plotForecasts } from '@/domain/forecast';
import { outlookOn, picked, recordsOf, saw } from '@/domain/forecast/test-season';
import { aTree } from '@/domain/tasks/test-plot';
import { diaryOf } from './diary';

const bloom = (date: string) => saw({ treeId: 't' }, date, { milestone: 'full-flower' });
const pick = (date: string) => picked('', date, { treeId: 't', plantingId: undefined });

function diary(today: string, observations = [bloom('2027-05-01')], harvests = [] as string[]) {
  const trees = [aTree('t', { plantedYear: 2015 })];
  const records = recordsOf({ trees, observations, harvests: harvests.map(pick) });
  const [one] = plotForecasts(records, outlookOn(today)).trees;
  if (!one) throw new Error('No tree');
  return diaryOf(one, today);
}

describe('the diary of a tree', () => {
  it('waits for a second year', () => {
    expect(diary('2027-06-01')).toBeNull();
    expect(diary('2028-02-01')?.years).toEqual([2027]);
  });

  it('puts the latest three years side by side, with the days that are known', () => {
    const blossom = ['2024-05-03', '2025-05-09', '2026-04-28', '2027-05-01'].map(bloom);
    const found = diary('2027-06-01', blossom, ['2026-10-02', '2026-09-18', '2026-09-25']);
    expect(found).toEqual({
      years: [2027, 2026, 2025],
      rows: [
        { label: expect.stringMatching(/blossom|flower/), days: ['1 May', '28 Apr', '9 May'] },
        { label: 'First picked', days: [null, '18 Sep', null] },
        { label: 'Last picked', days: [null, '2 Oct', null] },
      ],
    });
  });

  it('leaves out what was looked for and was not there', () => {
    const missed = { ...bloom('2026-04-20'), notYet: true };
    expect(diary('2027-06-01', [missed])).toBeNull();
  });
});
