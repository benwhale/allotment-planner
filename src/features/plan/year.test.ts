import { describe, expect, it } from 'vitest';
import { type Draft, FOR_GOOD } from '@/domain/suggest';
import { stageOf, yearWords } from './year';

const so = (
  placed: number,
  unplaced: number,
  from: string[] = [],
  until = '2027-10-01',
  aside: Partial<Record<'staying' | 'leftOut' | 'already', number>> = {},
) =>
  stageOf(
    {
      draft: {
        beds: [
          {
            placements: Array(placed).fill({}),
            standing: from.map((day, i) => ({ from: day, until, crop: { id: `${i}` } })),
          },
        ],
        unplaced: Array(unplaced).fill({}),
        staying: Array(aside.staying ?? 0).fill({}),
        leftOut: Array(aside.leftOut ?? 0).fill({}),
        already: Array(aside.already ?? 0).fill({}),
      } as unknown as Draft,
    },
    2027,
  );

describe('how far the plan has got', () => {
  it('goes from an empty list to plans in the beds', () => {
    expect(so(0, 0).stage).toBe('empty');
    expect(so(0, 3)).toMatchObject({ stage: 'listed', count: 3, waiting: 3 });
    expect(so(18, 2, ['2027-08-01']).stage).toBe('drafted');
    expect(so(0, 1, ['2026-10-20', '2027-06-01'])).toMatchObject({
      stage: 'planned',
      count: 2,
      waiting: 1,
    });
  });

  it('does not take what is left of the year before for a plan, nor what stays for years', () => {
    expect(so(0, 0, ['2027-03-01'], FOR_GOOD).stage).toBe('empty');
    expect(so(0, 0, ['2026-07-04']).stage).toBe('empty');
  });

  it('counts what is planned already beside what is only drafted', () => {
    expect(yearWords(so(6, 0, ['2027-04-01', '2027-05-01']), 2027)).toBe(
      '2 crops are in your beds for 2027 already. Your draft has a place for 6 more, which you can still use.',
    );
  });

  it('knows a list of which nothing is for the draft from an empty one', () => {
    for (const why of ['staying', 'leftOut', 'already']) {
      const only = so(0, 0, [], undefined, { [why]: 1 });
      expect(only).toMatchObject({ stage: 'aside', count: 1 });
      expect(yearWords(only, 2027)).toBe(
        'You have 1 crop on your list. It is not in the draft. Open the draft to see why.',
      );
    }
  });

  it('says so in words', () => {
    expect(yearWords(so(18, 2), 2027)).toMatch(/^Your draft has a place for 18 of your 20 crops\./);
    expect(yearWords(so(0, 1, ['2027-08-01']), 2027)).toBe(
      '1 crop is in your beds for 2027. 1 on your list has no bed yet.',
    );
  });
});
