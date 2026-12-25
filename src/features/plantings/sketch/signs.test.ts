import { describe, expect, it } from 'vitest';
import type { BedChoice, Suits } from '@/domain/grow-list/beds';
import type { Bed } from '@/domain/types';
import { signsFor } from './signs';

const choice = (
  id: string,
  suits: Suits,
  isBest = false,
): Pick<BedChoice, 'bed' | 'suits'> & {
  isBest: boolean;
} => ({ bed: { id } as Bed, suits, isBest });

describe('the signs on the beds', () => {
  it('are a star for the best, and how well each of the others suits', () => {
    const choices = [
      choice('a', 'good', true),
      choice('b', 'good'),
      choice('c', 'possible'),
      choice('d', 'poor'),
    ];
    expect(signsFor(choices)).toEqual({ a: 'best', b: 'good', c: 'possible', d: 'poor' });
  });

  it('have no stars when most of the beds are as good as each other', () => {
    const [one, two, three] = ['a', 'b', 'c'].map((id) => choice(id, 'good', true)) as [
      ReturnType<typeof choice>,
      ReturnType<typeof choice>,
      ReturnType<typeof choice>,
    ];
    expect(signsFor([one, two])).toEqual({ a: 'best', b: 'best' });
    expect(signsFor([one, two, three])).toEqual({ a: 'good', b: 'good', c: 'good' });
  });
});
