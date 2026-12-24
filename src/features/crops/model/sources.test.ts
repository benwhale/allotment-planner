import { describe, expect, it } from 'vitest';
import { builtInCrops } from '@/data/crops';
import { builtInProblems } from '@/data/problems';
import { sourcesOf } from './sources';

describe('where the figures come from', () => {
  it('goes by who wrote the pages, in the order they are first named', () => {
    expect(
      sourcesOf([
        'https://www.rhs.org.uk/vegetables/leeks/grow-your-own',
        'https://www.kingsseeds.com/leek',
        'https://www.rhs.org.uk/problems/leek-rust',
      ]),
    ).toEqual([
      {
        name: 'Royal Horticultural Society',
        pages: [
          'https://www.rhs.org.uk/vegetables/leeks/grow-your-own',
          'https://www.rhs.org.uk/problems/leek-rust',
        ],
      },
      { name: 'Kings Seeds', pages: ['https://www.kingsseeds.com/leek'] },
    ]);
  });

  it('has a name for every site that the library uses', () => {
    const pages = [...builtInCrops, ...builtInProblems].flatMap(({ sources }) => sources);
    const unnamed = sourcesOf(pages).filter(({ name }) => name.includes('.'));
    expect(unnamed.map(({ name }) => name)).toEqual([]);
  });

  it('falls back on the address of a site that it does not know', () => {
    expect(sourcesOf(['https://www.example.org/oca'])[0]?.name).toBe('example.org');
  });
});
