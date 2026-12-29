import { describe, expect, it } from 'vitest';
import { toldApart, whichOf } from './compass';

const tree = (id: string, x: number, y: number, name = 'Plum tree') => ({ id, name, x, y });

describe('whichOf', () => {
  const [left, right] = [tree('left', 100, 300), tree('right', 900, 300)];

  it('tells things of one name apart by where they stand', () => {
    const apple = tree('apple', 500, 100, 'Apple tree');
    expect([...whichOf([left, apple, right], 0)]).toEqual([
      ['left', 'to the west'],
      ['right', 'to the east'],
    ]);
  });

  it('can put it into the names, and leaves the others alone', () => {
    const apple = tree('apple', 500, 100, 'Apple tree');
    expect(toldApart([left, apple, right], 0).map(({ name }) => name)).toEqual([
      'Plum tree to the west',
      'Apple tree',
      'Plum tree to the east',
    ]);
  });

  it('goes by where north is on the plot', () => {
    // North is on the right of the map.
    expect(whichOf([left, right], 90).get('right')).toBe('to the north');
    expect(whichOf([left, right], 90).get('left')).toBe('to the south');
  });

  it('says nothing that would fit two of them', () => {
    const near = tree('near', 880, 300);
    expect([...whichOf([left, near, right], 0)]).toEqual([['left', 'to the west']]);
    expect(whichOf([left, { ...left, id: 'same' }], 0).size).toBe(0);
  });
});
