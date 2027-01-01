import { expect, it } from 'vitest';
import { bedGroups } from './bed-groups';

const bed = (id: string, ...nouns: string[]) => ({ id, nouns });

it('offers all beds, and the crops that stand in more than one of them', () => {
  const beds = [
    bed('1', 'leeks', 'onions'),
    bed('2', 'onions'),
    bed('3', 'onions', 'leeks'),
    bed('4'),
  ];
  expect(bedGroups(beds)).toEqual([
    { label: 'All beds', ids: ['1', '2', '3', '4'] },
    { label: 'Onions', ids: ['1', '2', '3'] },
    { label: 'Leeks', ids: ['1', '3'] },
  ]);
});

it('does not say all beds twice', () => {
  expect(bedGroups([bed('1', 'leeks'), bed('2', 'leeks')])).toHaveLength(1);
});
