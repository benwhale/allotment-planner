import { describe, expect, it } from 'vitest';
import { builtInCrops, searchCrops } from '..';
import { normalise } from './search';

const find = (query: string) => searchCrops(builtInCrops, query).map((m) => m.crop.id);

describe('crop search', () => {
  it('finds crops by any name people use', () => {
    expect(find('courgette')[0]).toBe('courgette');
    expect(find('zucchini')[0]).toBe('courgette');
    expect(find('corn on the cob')[0]).toBe('sweetcorn');
    expect(find('PSB')[0]).toBe('purple-sprouting-broccoli');
    expect(find('greengage')[0]).toBe('plum');
  });

  it('ignores case, plurals, accents and punctuation', () => {
    expect(find('  Tomatoes ')[0]).toBe('tomato');
    expect(find('strawberries')[0]).toBe('strawberry');
    expect(find('purple-sprouting broccoli')[0]).toBe('purple-sprouting-broccoli');
    expect(normalise("Lobjoit's Crème")).toBe('lobjoits creme');
  });

  it('matches part of a word and words in any order', () => {
    expect(find('pars')).toEqual(['parsnip']);
    expect(find('bean broad')[0]).toBe('broad-bean');
    expect(find('beans')).toEqual(expect.arrayContaining(['broad-bean', 'runner-bean']));
    expect(find('lettuce')).toHaveLength(2);
  });

  it('finds a variety and says which one', () => {
    const [first] = searchCrops(builtInCrops, 'musselburgh');
    expect(first?.crop.id).toBe('leek');
    expect(first?.variety?.name).toBe('Musselburgh');
    expect(searchCrops(builtInCrops, 'gardeners delight')[0]?.variety?.id).toBe(
      'gardeners-delight',
    );
  });

  it("puts a crop's own name above other matches", () => {
    // 'Victoria' is a plum and a rhubarb, and 'pea' starts 'Pearl', a parsnip.
    expect(find('victoria').sort()).toEqual(['plum', 'rhubarb']);
    expect(find('apple')[0]).toBe('apple');
    expect(searchCrops(builtInCrops, 'apple')[0]?.variety).toBeUndefined();
  });

  it('forgives spelling slips only when nothing matches', () => {
    expect(find('brocolli')[0]).toBe('purple-sprouting-broccoli');
    expect(find('courgete')[0]).toBe('courgette');
    expect(find('rubharb')[0]).toBe('rhubarb');
    expect(find('xyzzy')).toEqual([]);
    expect(find('leak')[0]).toBe('leek');
    expect(find('zzz')).toEqual([]); // too short to guess at
  });

  it('returns everything for an empty search', () => {
    expect(find(' ')).toHaveLength(builtInCrops.length);
  });
});
